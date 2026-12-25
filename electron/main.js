// electron/main.js
// Core Electron main process.
// Spawns Python backend with explicit paths, queues startup IPC until backend-ready,
// uses buffered async logging, async dialogs/PowerShell, and visibility-aware broadcasts.

const T0 = Date.now();

const { app, BrowserWindow, ipcMain, shell, dialog, Menu, screen, Tray, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn, exec, execFile } = require("child_process");
const readline = require("readline");

const DEV_URL = process.env.ELECTRON_START_URL || "";
const PERF_ENABLED = process.env.ORBIT_PERF === "1";
const DEBUG_IPC = process.env.ORBIT_DEBUG === "1";

const perfMarks = {};
function mark(name) {
  if (perfMarks[name] !== undefined) return;
  perfMarks[name] = Date.now() - T0;
  if (PERF_ENABLED) {
    console.log(`[perf] ${name} +${perfMarks[name]}ms`);
  }
}

// Global window, tray, and process references
let dashboardWindow = null;
let orbitWindow = null;
let pyProcess = null;
let tray = null;
let cachedTrayIcon = null; // Single cached nativeImage prevents tray icon handle leaks
let minimizeToTray = false;

// Startup & IPC state
let backendReady = false;
let pendingActions = [];
let spawnAttempts = [];
let lastPythonHeartbeat = Date.now();
let lastReportedMonitorStatus = "connected";
let cachedFocusMessages = undefined; // undefined = not loaded yet
let cachedLastBootstrap = null;
let cachedFocusState = { active: false, task: null };

let dbFilePath = "";
let logFilePath = "";
app.isQuitting = false;

// Buffered async log writer
const logBuffer = [];
let logFlushInFlight = false;

function writeLog(level, message) {
  const timestamp = new Date().toISOString().replace("T", " ").substring(0, 19);
  logBuffer.push(`[${timestamp}] [${level}] [Electron.Main] ${message}\n`);
}

function flushLogsAsync() {
  if (!logFilePath || logBuffer.length === 0 || logFlushInFlight) return;
  logFlushInFlight = true;
  const chunk = logBuffer.splice(0, logBuffer.length).join("");
  fs.promises.appendFile(logFilePath, chunk, "utf8")
    .catch(() => {})
    .finally(() => {
      logFlushInFlight = false;
    });
}

function flushLogsSync() {
  if (!logFilePath || logBuffer.length === 0) return;
  try {
    fs.appendFileSync(logFilePath, logBuffer.splice(0, logBuffer.length).join(""), "utf8");
  } catch {
    // ignore shutdown log failure
  }
}

const logFlushTimer = setInterval(flushLogsAsync, 1000);
logFlushTimer.unref();

if (PERF_ENABLED) {
  const memTimer = setInterval(() => {
    const summary = app.getAppMetrics()
      .map((m) => `${m.type}:${Math.round(m.memory.workingSetSize / 1024)}MB`)
      .join(" ");
    console.log(`[perf] mem ${summary}`);
  }, 30000);
  memTimer.unref();
}

const QUIET_READ_ACTIONS = new Set([
  "getAllTasks",
  "getTaskList",
  "getTask",
  "getBootstrap",
  "getSettings",
  "getAnalytics",
  "getResearch",
  "getTaskTimeBreakdown",
  "getFocusMessages",
  "getRunningApps",
  "getDataDirectory",
  "logEntry",
]);

function getInstallerConfig() {
  const possiblePaths = [
    path.join(path.dirname(process.execPath), "config.json"),
    path.join(app.getPath("userData"), "config.json"),
    path.join(__dirname, "../config.json"),
  ];
  for (const configPath of possiblePaths) {
    if (fs.existsSync(configPath)) {
      try {
        return JSON.parse(fs.readFileSync(configPath, "utf8"));
      } catch (err) {
        writeLog("WARNING", `Failed to parse config at ${configPath}: ${err.message}`);
      }
    }
  }
  return null;
}

function getStoragePaths() {
  const config = getInstallerConfig();
  let storageDir = (config && (config.dataDir || config.storageDir))
    ? (config.dataDir || config.storageDir)
    : path.join(app.getPath("userData"), "orbitcore");

  if (!fs.existsSync(storageDir)) {
    try {
      fs.mkdirSync(storageDir, { recursive: true });
    } catch {
      storageDir = path.join(app.getPath("userData"), "orbitcore");
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  dbFilePath = process.env.ORBIT_DB_PATH || path.join(storageDir, "orbit_tracker.db");
  logFilePath = path.join(storageDir, "orbit_tracker.log");
}

function broadcast(channel, data, { visibleOnly = false } = {}) {
  const targets = [dashboardWindow, orbitWindow];
  for (const win of targets) {
    if (!win || win.isDestroyed()) continue;
    if (visibleOnly && !win.isVisible()) continue;
    win.webContents.send(channel, data);
  }
}

function setMonitorStatus(nextStatus) {
  if (nextStatus === lastReportedMonitorStatus) return;
  lastReportedMonitorStatus = nextStatus;
  broadcast("monitor-status", { status: nextStatus });
}

function sendActionToPython(action, payload = {}) {
  if (!backendReady && action !== "setPaths") {
    pendingActions.push({ action, payload });
    return;
  }
  if (pyProcess && !pyProcess.killed && pyProcess.stdin.writable) {
    if (DEBUG_IPC || !QUIET_READ_ACTIONS.has(action)) {
      writeLog("INFO", `Action -> Python: ${action}`);
    }
    pyProcess.stdin.write(JSON.stringify({ action, payload }) + "\n");
  } else if (action !== "logEntry") {
    writeLog("ERROR", `sendActionToPython blocked for '${action}' — process not writable.`);
  }
}

function flushPendingActions() {
  if (!pendingActions.length) return;
  const queued = pendingActions.splice(0, pendingActions.length);
  for (const item of queued) {
    sendActionToPython(item.action, item.payload);
  }
}

function pinOrbitToDesktop() {
  if (!orbitWindow || orbitWindow.isDestroyed()) return;
  try {
    const hwnd = orbitWindow.getNativeWindowHandle().readUInt32LE(0);
    const pinScriptPath = path.join(app.getPath("userData"), "pin_orbit.ps1");
    if (!fs.existsSync(pinScriptPath)) {
      const script = [
        "param([long]$hwnd)",
        "Add-Type @\"",
        "using System;",
        "using System.Runtime.InteropServices;",
        "public class Win32Pin {",
        "  [DllImport(\"user32.dll\")]",
        "  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);",
        "}",
        "\"@",
        "[Win32Pin]::SetWindowPos([IntPtr]$hwnd, [IntPtr]1, 0, 0, 0, 0, 3) | Out-Null",
      ].join("\n");
      fs.writeFileSync(pinScriptPath, script, "utf8");
    }
    execFile("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", pinScriptPath, String(hwnd)], (err) => {
      if (err) {
        writeLog("WARNING", `Failed to pin orbit window: ${err.message}`);
      } else {
        writeLog("INFO", "Orbit window pinned to desktop.");
      }
    });
  } catch (err) {
    writeLog("WARNING", `pinOrbitToDesktop error: ${err.message}`);
  }
}

function showDashboardWindow() {
  if (!dashboardWindow || dashboardWindow.isDestroyed()) {
    createDashboardWindow();
  } else {
    if (dashboardWindow.isMinimized()) dashboardWindow.restore();
    dashboardWindow.show();
    dashboardWindow.focus();
  }
}

// Rebuild only the lean tray context menu & tooltip whenever focus state changes.
// Never recreate new Tray() instances or reload icons from disk here (prevents OS handle leaks).
function updateTrayMenu() {
  if (!tray) return;
  const focusLabel = cachedFocusState.active
    ? `OrbitCore — Focus: ${cachedFocusState.task?.title || "Active Session"}`
    : "OrbitCore — Ready to focus";
  tray.setToolTip(focusLabel.slice(0, 120));

  const template = [
    { label: "Show Dashboard", click: () => showDashboardWindow() },
    {
      label: "Toggle Orbit Mode",
      click: () => {
        const orbitVisible = orbitWindow && !orbitWindow.isDestroyed() && orbitWindow.isVisible();
        if (orbitVisible) {
          orbitWindow.hide();
          showDashboardWindow();
        } else {
          if (dashboardWindow && !dashboardWindow.isDestroyed()) dashboardWindow.hide();
          if (!orbitWindow || orbitWindow.isDestroyed()) createOrbitWindow();
          else orbitWindow.show();
        }
      },
    },
    ...(cachedFocusState.active
      ? [{ label: "Stop Focus", click: () => sendActionToPython("stopFocus") }]
      : []),
    { type: "separator" },
    {
      label: "Quit OrbitCore",
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ];
  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  if (tray) return;
  const iconPath = path.join(__dirname, "../assets/icon.ico");
  if (!fs.existsSync(iconPath)) {
    writeLog("WARNING", `Tray icon missing at ${iconPath}`);
    return;
  }
  try {
    cachedTrayIcon = nativeImage.createFromPath(iconPath);
    tray = new Tray(cachedTrayIcon);
    tray.on("double-click", () => showDashboardWindow());
    updateTrayMenu();
  } catch (err) {
    writeLog("WARNING", `Failed to create system tray: ${err.message}`);
  }
}

function spawnPythonSubprocess() {
  const now = Date.now();
  spawnAttempts = spawnAttempts.filter((t) => now - t < 60000);

  if (spawnAttempts.length >= 3) {
    writeLog("ERROR", "Python subprocess crashed 3 times in 60s. Disabling auto-restart.");
    setMonitorStatus("offline");
    return;
  }

  spawnAttempts.push(now);
  backendReady = false;
  const isDev = !app.isPackaged;
  const pyArgs = ["--db", dbFilePath, "--log", logFilePath];

  if (isDev) {
    pyProcess = spawn("python", ["-u", path.join(__dirname, "../server/monitor.py"), ...pyArgs], {
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });
  } else {
    const binaryPath = path.join(process.resourcesPath, "server/dist/orbit_monitor/orbit_monitor.exe");
    pyProcess = spawn(binaryPath, pyArgs, {
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });
  }
  mark("python-spawned");

  const outputReader = readline.createInterface({
    input: pyProcess.stdout,
    terminal: false,
  });

  outputReader.on("line", (line) => {
    mark("python-first-line");
    try {
      const { channel, data } = JSON.parse(line);
      lastPythonHeartbeat = Date.now();
      setMonitorStatus("connected");

      if (channel === "backend-ready" || channel === "paths-initialized") {
        mark("python-db-ready");
        backendReady = true;
        flushPendingActions();
      } else if (channel === "bootstrap") {
        cachedLastBootstrap = data;
        if (data?.settings) {
          minimizeToTray = data.settings.minimizeToTray === "true";
        }
      } else if (channel === "settings-map") {
        if (data) {
          minimizeToTray = data.minimizeToTray === "true";
        }
      } else if (channel === "focus-started") {
        cachedFocusState = { active: true, task: data?.task || null };
        updateTrayMenu();
      } else if (channel === "focus-stopped") {
        cachedFocusState = { active: false, task: null };
        updateTrayMenu();
      } else if (channel === "focus-intervention" && data?.mode === "hard_block") {
        const activeWin = (orbitWindow && !orbitWindow.isDestroyed() && orbitWindow.isVisible())
          ? orbitWindow
          : dashboardWindow;
        if (activeWin && !activeWin.isDestroyed()) {
          activeWin.show();
          activeWin.focus();
        }
      }

      const visibleOnly = channel === "monitor-update" || channel === "focus-tick" || channel === "heartbeat";
      broadcast(channel, data, { visibleOnly });
    } catch {
      writeLog("WARNING", `Malformed Python stdout line: ${line}`);
    }
  });

  pyProcess.stderr.on("data", (data) => {
    writeLog("ERROR", `Python stderr: ${data.toString().trim()}`);
  });

  pyProcess.on("close", (code) => {
    writeLog("WARNING", `Python subprocess exited with code: ${code}`);
    pyProcess = null;
    backendReady = false;
    if (app.isQuitting) return;

    setTimeout(() => {
      setMonitorStatus(spawnAttempts.length >= 3 ? "offline" : "reconnecting");
      spawnPythonSubprocess();
    }, 2000);
  });
}

// Watchdog timer: 40s threshold matching 15s smart heartbeat
const watchdogTimer = setInterval(() => {
  if (pyProcess && !app.isQuitting) {
    const elapsed = Date.now() - lastPythonHeartbeat;
    if (elapsed > 40000) {
      writeLog("WARNING", `Python backend heartbeat overdue (${Math.round(elapsed / 1000)}s).`);
      setMonitorStatus("offline");
    }
  }
}, 15000);
watchdogTimer.unref();

function validateSettings(data) {
  if (typeof data !== "object" || data === null) return null;
  const validated = {};
  if (Object.prototype.hasOwnProperty.call(data, "checkInterval")) {
    const val = parseInt(data.checkInterval, 10);
    if (!isNaN(val) && val >= 1 && val <= 10) validated.checkInterval = String(val);
  }
  if (Object.prototype.hasOwnProperty.call(data, "retentionDays")) {
    const val = parseInt(data.retentionDays, 10);
    if (!isNaN(val) && val >= 7 && val <= 365) validated.retentionDays = String(val);
  }
  if (Object.prototype.hasOwnProperty.call(data, "researchEnabled")) {
    const val = String(data.researchEnabled).toLowerCase();
    if (val === "true" || val === "false") validated.researchEnabled = val;
  }
  return Object.keys(validated).length > 0 ? validated : null;
}

function loadFocusMessages() {
  if (cachedFocusMessages !== undefined) return cachedFocusMessages;
  const isDev = !app.isPackaged;
  const msgPath = isDev
    ? path.join(__dirname, "../focusModemsgs.txt")
    : path.join(path.dirname(process.execPath), "focusModemsgs.txt");

  cachedFocusMessages = null;
  if (fs.existsSync(msgPath)) {
    try {
      const content = fs.readFileSync(msgPath, "utf8");
      const matches = [];
      for (const line of content.split(/\r?\n/)) {
        const m = line.match(/^\d+\.\s+"(.*)"$/);
        if (m) matches.push(m[1]);
      }
      if (matches.length > 0) cachedFocusMessages = matches;
    } catch (e) {
      writeLog("WARNING", `Failed to read focusModemsgs.txt: ${e.message}`);
    }
  }
  return cachedFocusMessages;
}

function attachNavigationGuard(windowRef) {
  windowRef.webContents.on("will-navigate", (event, url) => {
    const allowedDev = DEV_URL && url.startsWith(DEV_URL);
    if (!allowedDev && !url.startsWith("file://")) {
      event.preventDefault();
      writeLog("WARNING", `Navigation attempt blocked to: ${url}`);
    }
  });
}

function loadRenderer(win, hash) {
  if (DEV_URL) {
    return win.loadURL(hash ? `${DEV_URL}#${hash}` : DEV_URL);
  }
  return win.loadFile(path.join(__dirname, "../dist/index.html"), hash ? { hash } : undefined);
}

function createDashboardWindow({ startHidden = false } = {}) {
  const { width: workWidth, height: workHeight, x: workX, y: workY } = screen.getPrimaryDisplay().workArea;
  const windowWidth = 1280;
  const windowHeight = 800;

  dashboardWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    x: Math.max(workX, workX + Math.round((workWidth - windowWidth) / 2)),
    y: Math.max(workY, workY + Math.round((workHeight - windowHeight) / 2)),
    minWidth: 900,
    minHeight: 600,
    title: "Orbit Task Tracker",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mark("dashboard-created");

  dashboardWindow.setMenuBarVisibility(false);
  loadRenderer(dashboardWindow);

  dashboardWindow.once("ready-to-show", () => {
    mark("dashboard-ready-to-show");
    // Windows lacks macOS openAsHidden; suppress initial show when launched at login
    if (!startHidden && dashboardWindow && !dashboardWindow.isDestroyed()) {
      dashboardWindow.show();
    }
  });

  attachNavigationGuard(dashboardWindow);

  dashboardWindow.on("close", (event) => {
    if (!app.isQuitting) {
      const orbitVisible = orbitWindow && !orbitWindow.isDestroyed() && orbitWindow.isVisible();
      if (minimizeToTray || orbitVisible) {
        event.preventDefault();
        dashboardWindow.hide();
      } else {
        app.quit();
      }
    }
  });

  dashboardWindow.on("closed", () => {
    dashboardWindow = null;
  });
}

function createOrbitWindow() {
  const { width: workWidth, height: workHeight, x: workX, y: workY } = screen.getPrimaryDisplay().workArea;
  const widgetWidth = 280;
  const widgetHeight = 330;

  orbitWindow = new BrowserWindow({
    width: widgetWidth,
    height: widgetHeight,
    x: workX + workWidth - widgetWidth - 24,
    y: workY + workHeight - widgetHeight - 24,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  orbitWindow.setOpacity(0.75);
  loadRenderer(orbitWindow, "orbit");
  attachNavigationGuard(orbitWindow);

  orbitWindow.on("close", (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      orbitWindow.hide();
      if (!dashboardWindow || dashboardWindow.isDestroyed()) {
        createDashboardWindow();
      } else {
        dashboardWindow.show();
      }
    }
  });

  orbitWindow.on("closed", () => {
    orbitWindow = null;
  });
}

// ─── App Lifecycle ────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  mark("app-ready");
  Menu.setApplicationMenu(null);
  getStoragePaths();
  const launchedHidden =
    process.argv.includes("--hidden") ||
    Boolean(app.getLoginItemSettings && app.getLoginItemSettings().wasOpenedAtLogin);
  createDashboardWindow({ startHidden: launchedHidden });
  createTray();
  spawnPythonSubprocess();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createDashboardWindow();
    }
  });
});

// ─── IPC Handlers ─────────────────────────────────────────────────────────────

ipcMain.on("task-action", async (event, { action, payload }) => {
  if (DEBUG_IPC || !QUIET_READ_ACTIONS.has(action)) {
    writeLog("INFO", `Received task-action: ${action}`);
  }

  if (action === "changeMode") {
    const targetMode = payload?.mode;
    if (targetMode === "orbit") {
      if (dashboardWindow && !dashboardWindow.isDestroyed()) dashboardWindow.hide();
      if (!orbitWindow || orbitWindow.isDestroyed()) {
        createOrbitWindow();
      } else {
        orbitWindow.show();
        if (cachedLastBootstrap) orbitWindow.webContents.send("bootstrap", cachedLastBootstrap);
        if (cachedFocusState.active) {
          orbitWindow.webContents.send("focus-started", { taskId: cachedFocusState.task?.id, task: cachedFocusState.task });
        }
      }
    } else {
      if (orbitWindow && !orbitWindow.isDestroyed()) orbitWindow.hide();
      if (!dashboardWindow || dashboardWindow.isDestroyed()) {
        createDashboardWindow();
      } else {
        dashboardWindow.show();
        if (cachedFocusState.active) {
          dashboardWindow.webContents.send("focus-started", { taskId: cachedFocusState.task?.id, task: cachedFocusState.task });
        }
      }
    }
  } else if (action === "getFocusMessages") {
    event.sender.send("focus-messages", loadFocusMessages());
  } else if (action === "backupDatabase") {
    const parentWin = dashboardWindow || orbitWindow;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(parentWin, {
      title: "Backup OrbitCore Database",
      defaultPath: path.join(app.getPath("documents"), `orbitcore_backup_${dateStamp}.db`),
      filters: [{ name: "SQLite Database", extensions: ["db"] }],
    });
    if (!canceled && filePath) {
      sendActionToPython("backupDatabaseFile", { filePath });
    }
  } else if (action === "set-minimize-to-tray") {
    minimizeToTray = Boolean(payload?.enabled);
  } else if (action === "set-login-item") {
    const enabled = Boolean(payload?.enabled);
    try {
      // Explicit path + --hidden arg prevents flashing the dashboard window on Windows sign-in
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: process.execPath,
        args: ["--hidden"],
      });
      event.sender.send("login-item-status", { enabled });
    } catch (e) {
      writeLog("ERROR", `Failed to update login item settings: ${e.message}`);
      event.sender.send("login-item-status", { enabled: false, error: e.message });
    }
  } else if (action === "exportSettings") {
    const parentWin = dashboardWindow || orbitWindow;
    const { canceled, filePath } = await dialog.showSaveDialog(parentWin, {
      title: "Export Settings",
      defaultPath: path.join(app.getPath("documents"), "orbit_settings.json"),
      filters: [{ name: "JSON files", extensions: ["json"] }],
    });
    if (!canceled && filePath) {
      sendActionToPython("exportSettingsFile", { filePath });
    }
  } else if (action === "importSettings") {
    const parentWin = dashboardWindow || orbitWindow;
    const { canceled, filePaths } = await dialog.showOpenDialog(parentWin, {
      title: "Import Settings",
      defaultPath: app.getPath("documents"),
      filters: [{ name: "JSON files", extensions: ["json"] }],
      properties: ["openFile"],
    });
    if (!canceled && filePaths && filePaths.length > 0) {
      try {
        const content = await fs.promises.readFile(filePaths[0], "utf8");
        const validated = validateSettings(JSON.parse(content));
        if (validated) {
          for (const [key, value] of Object.entries(validated)) {
            sendActionToPython("saveSetting", { key, value });
          }
          event.sender.send("settings-imported", { success: true });
        } else {
          event.sender.send("settings-imported", { success: false, error: "Invalid settings format" });
        }
      } catch (e) {
        writeLog("ERROR", `Failed to import settings: ${e.message}`);
        event.sender.send("settings-imported", { success: false, error: e.message });
      }
    }
  } else if (action === "toggle-orbit-hover") {
    if (orbitWindow && !orbitWindow.isDestroyed()) {
      const nextState = !orbitWindow.isAlwaysOnTop();
      orbitWindow.setAlwaysOnTop(nextState);
      broadcast("orbit-hover-status", { alwaysOnTop: nextState });
    }
  } else if (action === "set-orbit-opacity") {
    if (orbitWindow && !orbitWindow.isDestroyed()) {
      orbitWindow.setOpacity(parseFloat(payload?.opacity) || 0.75);
    }
  } else if (action === "set-orbit-display-mode") {
    const mode = payload?.displayMode;
    if (orbitWindow && !orbitWindow.isDestroyed()) {
      if (mode === "pinned") {
        pinOrbitToDesktop();
        orbitWindow.setAlwaysOnTop(false);
      } else if (mode === "overlay") {
        orbitWindow.setAlwaysOnTop(true);
      } else if (mode === "floating") {
        orbitWindow.setAlwaysOnTop(false);
      }
    }
  } else if (action === "getRunningApps") {
    exec("tasklist /fo csv /nh", (error, stdout) => {
      if (!error && stdout) {
        const uniqueApps = new Map();
        for (const line of stdout.trim().split(/\r?\n/)) {
          const parts = line.split(",");
          if (parts.length > 0) {
            const name = parts[0].replace(/"/g, "").trim();
            if (name && !name.toLowerCase().includes("system") && !name.toLowerCase().includes("svchost") && name.endsWith(".exe")) {
              uniqueApps.set(name.toLowerCase(), {
                name: name.toLowerCase(),
                displayName: name.replace(/\.exe$/i, ""),
              });
            }
          }
        }
        event.sender.send("running-apps", Array.from(uniqueApps.values()).slice(0, 40));
      } else {
        event.sender.send("running-apps", []);
      }
    });
  } else if (action === "getDataDirectory") {
    event.sender.send("data-directory", path.dirname(dbFilePath));
  } else {
    sendActionToPython(action, payload);
  }
});

ipcMain.on("write-log", (event, { level, message }) => {
  if (level === "PERF" && message) {
    mark(message);
  }
  writeLog(level, message);
});

ipcMain.on("open-log-file", () => {
  flushLogsSync();
  if (fs.existsSync(logFilePath)) {
    shell.openPath(logFilePath);
  }
});

ipcMain.handle("get-data-directory", () => path.dirname(dbFilePath));

// ─── Shutdown ─────────────────────────────────────────────────────────────────

app.on("before-quit", () => {
  app.isQuitting = true;
  if (tray) {
    // Explicitly release the native Windows tray handle on shutdown
    tray.destroy();
    tray = null;
    cachedTrayIcon = null;
  }
  if (pyProcess) {
    try {
      pyProcess.stdin.end();
    } catch {
      // ignore
    }
    pyProcess.kill();
    pyProcess = null;
  }
  flushLogsSync();
});

app.on("window-all-closed", () => {
  flushLogsSync();
  if (process.platform !== "darwin") {
    app.quit();
  }
});
