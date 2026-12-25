// src/App.jsx
// Core React shell with lazy-loaded views, keyed task store, on-demand analytics,
// and isolated FocusStatusBar to minimize re-renders.

import React, { useState, useEffect, useCallback, useReducer, useMemo, useRef, lazy, Suspense } from "react";
import DashboardPage from "./pages/DashboardPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import RemindersOverlay from "./components/layout/RemindersOverlay.jsx";
import FocusModeOverlay from "./components/layout/FocusModeOverlay.jsx";
import FocusStatusBar from "./components/layout/FocusStatusBar.jsx";
import Icon from "./components/ui/Icon.jsx";
import { useTheme } from "./hooks/useTheme";
import THEMES from "./data/themes";

// Code-split heavy views and non-critical modals (Three.js) with hover prefetchers
const loadOrbitPage = () => import("./pages/OrbitPage.jsx");
const loadAnalyticsPage = () => import("./pages/AnalyticsPage.jsx");
const loadFirstRunModal = () => import("./components/ui/FirstRunModal.jsx");
const loadKeyboardHelpModal = () => import("./components/ui/KeyboardHelpModal.jsx");
const loadCommandPalette = () => import("./components/ui/CommandPalette.jsx");

const OrbitPage = lazy(loadOrbitPage);
const AnalyticsPage = lazy(loadAnalyticsPage);
const FirstRunModal = lazy(loadFirstRunModal);
const KeyboardHelpModal = lazy(loadKeyboardHelpModal);
const CommandPalette = lazy(loadCommandPalette);

function tasksReducer(state, action) {
  switch (action.type) {
    case "BOOTSTRAP":
    case "SET_PAGE": {
      const nextMap = action.offset === 0 ? new Map() : new Map(state.byId);
      for (const task of action.items || []) {
        if (!task.is_completed) nextMap.set(task.id, task);
      }
      return { byId: nextMap, total: action.total ?? nextMap.size };
    }
    case "SET_ALL": {
      const nextMap = new Map();
      for (const task of action.items || []) {
        if (!task.is_completed) nextMap.set(task.id, task);
      }
      return { byId: nextMap, total: nextMap.size };
    }
    case "UPSERT": {
      if (!action.task) return state;
      const nextMap = new Map(state.byId);
      const existed = nextMap.has(action.task.id);
      if (action.task.is_completed) {
        nextMap.delete(action.task.id);
        return { byId: nextMap, total: Math.max(0, state.total - (existed ? 1 : 0)) };
      }
      nextMap.set(action.task.id, action.task);
      return { byId: nextMap, total: state.total + (existed ? 0 : 1) };
    }
    case "REMOVE": {
      const ids = action.ids || [];
      if (!ids.length) return state;
      const nextMap = new Map(state.byId);
      let removed = 0;
      for (const id of ids) {
        if (nextMap.delete(id)) removed += 1;
      }
      return { byId: nextMap, total: Math.max(0, state.total - removed) };
    }
    default:
      return state;
  }
}

const ViewFallback = (
  <div className="w-full h-64 flex items-center justify-center text-xs text-on-surface-variant">
    Loading view...
  </div>
);

export default function App() {
  const initialMode = window.location.hash === "#orbit" ? "orbit" : "dashboard";
  const [currentMode, setCurrentMode] = useState(initialMode);
  const [activeTab, setActiveTab] = useState("tasks");
  const [tasksState, dispatchTasks] = useReducer(tasksReducer, { byId: new Map(), total: 0 });
  const [activeTask, setActiveTask] = useState(null);
  const [settings, setSettings] = useState({});
  const [focusMessages, setFocusMessages] = useState([]);
  const [isFocusActive, setIsFocusActive] = useState(false);
  const [monitorUpdate, setMonitorUpdate] = useState(null);
  const [overlayDismissedApp, setOverlayDismissedApp] = useState(null);
  const [todayFocusSeconds, setTodayFocusSeconds] = useState(0);
  const [monitorStatus, setMonitorStatus] = useState("connected");
  const [toast, setToast] = useState({ show: false, type: "success", message: "", actionLabel: "", onAction: null });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [showFirstRunModal, setShowFirstRunModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);

  const firstTasksMarkedRef = useRef(false);
  const lastAnalyticsFetchRef = useRef(0);
  const toastTimerRef = useRef(null);

  const taskList = useMemo(() => Array.from(tasksState.byId.values()), [tasksState.byId]);
  const isBeginnerMode = settings.beginnerMode === "true";

  const [themeName, setThemeName] = useState("dark-teal");
  const { applyTheme } = useTheme(themeName, setThemeName);
  const currentTheme = THEMES[themeName] || THEMES["dark-teal"];

  const toggleThemeMode = useCallback(() => {
    if (currentTheme.mode === "dark") {
      const target = themeName.replace("dark-", "light-");
      applyTheme(THEMES[target] ? target : "light-teal");
    } else {
      const target = themeName.replace("light-", "dark-");
      applyTheme(THEMES[target] ? target : "dark-teal");
    }
  }, [currentTheme.mode, themeName, applyTheme]);

  const triggerToast = useCallback((type, message, options = {}) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({
      show: true,
      type,
      message,
      actionLabel: options.actionLabel || "",
      onAction: options.onAction || null,
    });
    toastTimerRef.current = setTimeout(() => {
      setToast({ show: false, type: "success", message: "", actionLabel: "", onAction: null });
    }, type === "error" ? 4500 : 3200);
  }, []);

  const handlePauseFocus = useCallback((customMessage) => {
    window.electronAPI.sendTaskAction("stopFocus");
    triggerToast("success", customMessage || "Focus session stopped.");
  }, [triggerToast]);

  const handleModeTransition = useCallback((targetMode) => {
    setCurrentMode(targetMode);
    window.electronAPI.sendTaskAction("changeMode", { mode: targetMode });
  }, []);

  const handleStartFirstFocus = useCallback((task) => {
    if (task?.id) {
      window.electronAPI.sendTaskAction("startFocus", { taskId: task.id });
    }
    setActiveTab("tasks");
  }, []);

  // On-demand analytics with 60s TTL
  const requestAnalytics = useCallback((force = false) => {
    const now = Date.now();
    if (!force && lastAnalyticsFetchRef.current && now - lastAnalyticsFetchRef.current < 60000) {
      return;
    }
    lastAnalyticsFetchRef.current = now;
    setAnalyticsLoading(true);
    window.electronAPI.sendTaskAction("getAnalytics", { dayRange: 7 });
  }, []);

  // Predictive prefetch on sidebar hover / keyboard focus
  const prefetchTab = useCallback((tab) => {
    if (tab === "analytics" && !isBeginnerMode) {
      loadAnalyticsPage();
      requestAnalytics(false);
    } else if (tab === "orbit") {
      loadOrbitPage();
    } else if (tab === "help") {
      loadKeyboardHelpModal();
    } else if (tab === "palette") {
      loadCommandPalette();
    }
  }, [isBeginnerMode, requestAnalytics]);

  const loadMoreTasks = useCallback(() => {
    window.electronAPI.sendTaskAction("getTaskList", { limit: 100, offset: tasksState.byId.size });
  }, [tasksState.byId.size]);

  // Global desktop keyboard shortcuts
  useEffect(() => {
    const handleGlobalShortcuts = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      const isTyping = tag === "input" || tag === "textarea" || tag === "select";

      if (e.ctrlKey || e.metaKey) {
        if (e.key === "k" || e.key === "K") {
          e.preventDefault();
          loadCommandPalette();
          setShowCommandPalette((prev) => !prev);
        } else if (e.key === "o" || e.key === "O") {
          e.preventDefault();
          handleModeTransition(currentMode === "orbit" ? "dashboard" : "orbit");
        } else if (e.key === "1") {
          e.preventDefault();
          setActiveTab("tasks");
        } else if (e.key === "2" && !isBeginnerMode) {
          e.preventDefault();
          setActiveTab("analytics");
          requestAnalytics();
        } else if (e.key === "3") {
          e.preventDefault();
          setActiveTab("settings");
        }
        return;
      }

      if (e.key === "?" && !isTyping) {
        e.preventDefault();
        setShowHelpModal((prev) => !prev);
      } else if (e.key === "Escape" && !showHelpModal && !showFirstRunModal && !showCommandPalette && isFocusActive) {
        handlePauseFocus();
      }
    };
    window.addEventListener("keydown", handleGlobalShortcuts);
    return () => window.removeEventListener("keydown", handleGlobalShortcuts);
  }, [currentMode, handleModeTransition, isBeginnerMode, showHelpModal, showFirstRunModal, showCommandPalette, isFocusActive, handlePauseFocus, requestAnalytics]);

  // Main IPC subscriptions
  useEffect(() => {
    const markFirstTasks = () => {
      if (!firstTasksMarkedRef.current) {
        firstTasksMarkedRef.current = true;
        window.electronAPI.writeLogEntry("PERF", "renderer-first-tasks");
      }
    };

    window.electronAPI.onReceiveFromMain("bootstrap", (data) => {
      if (data?.tasksPage) {
        dispatchTasks({
          type: "BOOTSTRAP",
          items: data.tasksPage.items,
          total: data.tasksPage.total,
          offset: 0,
        });
        setTasksLoading(false);
        markFirstTasks();
      }
      if (data?.settings) {
        setSettings(data.settings);
        if (!data.settings.firstRunComplete || data.settings.firstRunComplete === "false") {
          setShowFirstRunModal(true);
        }
      }
    });

    window.electronAPI.onReceiveFromMain("tasks-page", (page) => {
      dispatchTasks({
        type: "SET_PAGE",
        items: page.items,
        total: page.total,
        offset: page.offset || 0,
      });
      setTasksLoading(false);
      markFirstTasks();
    });

    window.electronAPI.onReceiveFromMain("tasks-list", (tasks) => {
      dispatchTasks({ type: "SET_ALL", items: tasks });
      setTasksLoading(false);
      markFirstTasks();
    });

    window.electronAPI.onReceiveFromMain("task-upserted", ({ task }) => {
      dispatchTasks({ type: "UPSERT", task });
      if (task) {
        setActiveTask((prev) => (prev && prev.id === task.id ? (task.is_completed ? null : task) : prev));
      }
    });

    window.electronAPI.onReceiveFromMain("tasks-removed", ({ ids }) => {
      dispatchTasks({ type: "REMOVE", ids });
      if (ids?.length) {
        setActiveTask((prev) => (prev && ids.includes(prev.id) ? null : prev));
      }
    });

    window.electronAPI.onReceiveFromMain("settings-map", (settingsMap) => {
      setSettings(settingsMap);
      if (!settingsMap.firstRunComplete || settingsMap.firstRunComplete === "false") {
        setShowFirstRunModal(true);
      }
    });

    window.electronAPI.onReceiveFromMain("monitor-update", (update) => {
      setMonitorUpdate((prev) => {
        if (prev && prev.appName === update.appName && prev.isOnTask === update.isOnTask) {
          return prev;
        }
        return update;
      });
      if (update.isOnTask) {
        setOverlayDismissedApp(null);
      }
    });

    window.electronAPI.onReceiveFromMain("focus-tick", (tick) => {
      if (tick?.onTaskSecondsDelta) {
        setTodayFocusSeconds((prev) => prev + tick.onTaskSecondsDelta);
      }
    });

    window.electronAPI.onReceiveFromMain("focus-intervention", (data) => {
      if (data?.mode === "hard_block") {
        triggerToast("error", `Hard Block: Focus locked to "${data.taskTitle || "Task"}". Returning focus.`);
      } else {
        triggerToast("error", `Detour detected: "${data.appName || "another app"}".`);
      }
    });

    window.electronAPI.onReceiveFromMain("focus-started", (data) => {
      setIsFocusActive(true);
      setActiveTask((prev) => data?.task || prev);
    });

    window.electronAPI.onReceiveFromMain("focus-stopped", () => {
      setIsFocusActive(false);
      setActiveTask(null);
      setMonitorUpdate(null);
      setOverlayDismissedApp(null);
    });

    window.electronAPI.onReceiveFromMain("focus-messages", (msgs) => {
      if (msgs && msgs.length > 0) setFocusMessages(msgs);
    });

    window.electronAPI.onReceiveFromMain("monitor-status", (data) => {
      setMonitorStatus((prev) => (prev === data.status ? prev : data.status));
    });

    window.electronAPI.onReceiveFromMain("settings-imported", (data) => {
      if (data.success) {
        window.electronAPI.sendTaskAction("getSettings");
        triggerToast("success", "Settings successfully imported.");
      } else {
        triggerToast("error", `Import failed: ${data.error}`);
      }
    });

    window.electronAPI.onReceiveFromMain("settings-exported", (data) => {
      triggerToast(data.success ? "success" : "error", data.success ? "Settings exported." : `Export failed: ${data.error}`);
    });

    window.electronAPI.onReceiveFromMain("database-backed-up", (data) => {
      if (data?.success) {
        const kb = data.bytes ? ` (${Math.max(1, Math.round(data.bytes / 1024))} KB)` : "";
        triggerToast("success", `Database backup saved${kb}.`);
      } else {
        triggerToast("error", `Backup failed: ${data?.error || "Unknown error"}`);
      }
    });

    window.electronAPI.onReceiveFromMain("login-item-status", (data) => {
      if (data?.error) {
        triggerToast("error", `Startup toggle failed: ${data.error}`);
      } else {
        triggerToast("success", data?.enabled ? "OrbitCore will launch at Windows startup." : "Windows startup launch disabled.");
      }
    });

    window.electronAPI.onReceiveFromMain("analytics-data", (data) => {
      setAnalyticsData(data);
      setAnalyticsLoading(false);
    });

    window.electronAPI.onReceiveFromMain("deadline-reminder", (data) => {
      if (data.isRandomNudge) {
        triggerToast("success", data.nudgeMessage);
      } else if (data.isOverdue) {
        triggerToast("error", `Task overdue: "${data.title}".`);
      } else {
        triggerToast("error", `Deadline warning: "${data.title}" due in ${data.minutesLeft}m.`);
      }
    });

    // Single startup bootstrap request + cached focus messages
    window.electronAPI.sendTaskAction("getBootstrap", { limit: 100 });
    window.electronAPI.sendTaskAction("getFocusMessages");
  }, [triggerToast]);

  if (currentMode === "orbit") {
    return (
      <div className="relative w-screen h-screen bg-transparent overflow-hidden">
        <Suspense fallback={ViewFallback}>
          <OrbitPage
            taskList={taskList}
            settings={settings}
            onBackToDashboard={() => handleModeTransition("dashboard")}
          />
        </Suspense>
        {isFocusActive && monitorUpdate && !monitorUpdate.isOnTask && overlayDismissedApp !== monitorUpdate.appName && (
          <FocusModeOverlay
            activeTask={activeTask}
            monitorUpdate={monitorUpdate}
            focusMessages={focusMessages}
            onDismiss={() => setOverlayDismissedApp(monitorUpdate.appName)}
            onPauseFocus={() => handlePauseFocus()}
          />
        )}
        {toast.show && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg shadow-lg text-xs font-semibold backdrop-blur-md animate-fade-in ${
              toast.type === "success"
                ? "bg-primary-container text-on-primary-container"
                : "bg-error-container text-on-error-container"
            }`}
          >
            {toast.message}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-background text-on-background font-body-md min-h-screen overflow-x-clip flex">
      <nav
        role="navigation"
        aria-label="Primary Navigation"
        className={`fixed left-0 top-0 h-full z-40 flex flex-col w-[220px] transition-transform duration-200 ${
          isMobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
        style={{
          background: "var(--glass-bg-elevated)",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          borderRight: "1px solid var(--glass-border)",
        }}
      >
        <div className="flex items-center gap-3 px-5 pt-6 pb-5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 pulse-glow"
            style={{ background: "var(--primary-container)" }}
          >
            <Icon name="rocket_launch" size={20} style={{ color: "var(--primary)" }} />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-tight leading-none" style={{ color: "var(--primary)" }}>OrbitCore</p>
            <p className="text-[11px] mt-0.5" style={{ color: "var(--on-surface-variant)" }}>Focus Engine</p>
          </div>
        </div>

        <ul className="flex flex-col gap-1 px-3 py-4 flex-grow">
          {[
            { tab: "tasks", icon: "today", label: "Today", hidden: false },
            { tab: "analytics", icon: "insights", label: "Analytics", hidden: isBeginnerMode },
            { tab: "settings", icon: "settings", label: "Settings", hidden: false },
          ]
            .filter((item) => !item.hidden)
            .map(({ tab, icon, label }) => (
              <li key={tab}>
                <button
                  type="button"
                  onMouseEnter={() => prefetchTab(tab)}
                  onFocus={() => prefetchTab(tab)}
                  onClick={() => {
                    setActiveTab(tab);
                    setIsMobileMenuOpen(false);
                    if (tab === "analytics") requestAnalytics();
                  }}
                  aria-current={activeTab === tab ? "page" : undefined}
                  className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                    activeTab === tab
                      ? "text-primary font-bold"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/30"
                  }`}
                  style={
                    activeTab === tab
                      ? {
                          background: "var(--primary-container)",
                          color: currentTheme.mode === "light" ? "var(--on-primary-container)" : "var(--primary)",
                        }
                      : {}
                  }
                >
                  <Icon name={icon} size={20} />
                  {label}
                </button>
              </li>
            ))}

          <li>
            <button
              type="button"
              onMouseEnter={() => prefetchTab("help")}
              onFocus={() => prefetchTab("help")}
              onClick={() => {
                setShowHelpModal(true);
                setIsMobileMenuOpen(false);
              }}
              className="w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/30 transition-colors cursor-pointer"
            >
              <Icon name="help" size={20} />
              Help
              <kbd className="ml-auto font-mono-num text-xs px-1.5 py-0.5 rounded bg-surface text-on-surface-variant border border-outline-variant">?</kbd>
            </button>
          </li>

          <li className="mt-3 pt-3 border-t border-outline-variant/40">
            <button
              type="button"
              onMouseEnter={() => prefetchTab("orbit")}
              onFocus={() => prefetchTab("orbit")}
              onClick={() => handleModeTransition("orbit")}
              className="w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors cursor-pointer"
              style={{
                background: "var(--primary-container)",
                color: currentTheme.mode === "light" ? "var(--on-primary-container)" : "var(--primary)",
              }}
            >
              <Icon name="orbit" size={20} />
              Orbit Mode
              <span className="ml-auto font-mono-num text-xs font-medium opacity-80">3D</span>
            </button>
          </li>
        </ul>

        <div className="px-4 pb-5 pt-4 border-t border-outline-variant/30">
          <div className="flex items-center gap-2 mb-3" role="status" aria-live="polite">
            <span className={`w-2 h-2 rounded-full ${monitorStatus === "connected" ? "bg-tertiary" : "bg-error"}`} />
            <span className="text-xs font-medium text-on-surface-variant">
              {monitorStatus === "connected" ? "Connected" : "Monitor Offline"}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleThemeMode}
            className="w-full min-h-[44px] flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors hover:bg-surface-variant/40 cursor-pointer text-on-surface-variant hover:text-on-surface"
          >
            <Icon name={currentTheme.mode === "dark" ? "light_mode" : "dark_mode"} size={16} />
            {currentTheme.mode === "dark" ? "Light Mode" : "Dark Mode"}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(false)}
          className="md:hidden min-h-[44px] mx-4 mb-4 bg-surface-variant text-on-surface rounded-xl py-2.5 px-4 flex items-center justify-center gap-2 text-sm font-semibold"
        >
          Close
        </button>
      </nav>

      <main role="main" className="flex-1 md:ml-[220px] relative h-screen overflow-y-auto custom-scrollbar flex flex-col w-full">
        <FocusStatusBar
          isFocusActive={isFocusActive}
          activeTask={activeTask}
          autoStopMinutes={settings.autoStopMinutes}
          focusIntervalMode={settings.focusIntervalMode || "free"}
          onStopFocus={handlePauseFocus}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          onOpenCommandPalette={() => {
            loadCommandPalette();
            setShowCommandPalette(true);
          }}
          triggerToast={triggerToast}
        />

        <div className="pt-6 px-5 sm:px-8 pb-24 max-w-[1500px] w-full mx-auto flex-1 flex flex-col">
          <div key={activeTab} className="page-transition flex-1 flex flex-col">
          {activeTab === "tasks" && (
            <DashboardPage
              taskList={taskList}
              tasksTotal={tasksState.total}
              onLoadMoreTasks={loadMoreTasks}
              tasksLoading={tasksLoading}
              activeTask={activeTask}
              isFocusActive={isFocusActive}
              monitorUpdate={monitorUpdate}
              focusMessages={focusMessages}
              analyticsData={analyticsData}
              onRequestAnalytics={requestAnalytics}
              triggerToast={triggerToast}
              isBeginnerMode={isBeginnerMode}
            />
          )}

          {activeTab === "analytics" && !isBeginnerMode && (
            <Suspense fallback={ViewFallback}>
              <AnalyticsPage
                taskList={taskList}
                analyticsLoading={analyticsLoading}
                todayFocusSeconds={todayFocusSeconds}
                analyticsData={analyticsData}
                onRequestAnalytics={requestAnalytics}
                onNavigateToToday={() => setActiveTab("tasks")}
                onStartFirstFocus={handleStartFirstFocus}
                triggerToast={triggerToast}
              />
            </Suspense>
          )}

          {activeTab === "settings" && (
            <SettingsPage
              settings={settings}
              theme={currentTheme.mode}
              themeName={themeName}
              onThemeChange={applyTheme}
              allThemes={THEMES}
              toggleTheme={toggleThemeMode}
            />
          )}
          </div>
        </div>

        {toast.show && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-xs font-semibold backdrop-blur-md animate-fade-in flex items-center gap-3 ${
              toast.type === "success"
                ? "bg-primary-container text-on-primary-container"
                : "bg-error-container text-on-error-container"
            }`}
          >
            <Icon name={toast.type === "success" ? "check_circle" : "error"} size={18} />
            <span>{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction();
                  setToast({ show: false, type: "success", message: "", actionLabel: "", onAction: null });
                }}
                className="ml-1 px-2.5 py-1 rounded-md bg-surface text-on-surface font-bold text-[11px] hover:opacity-90 cursor-pointer"
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
        )}

        {showFirstRunModal && (
          <Suspense fallback={null}>
            <FirstRunModal onComplete={() => setShowFirstRunModal(false)} />
          </Suspense>
        )}

        {showHelpModal && (
          <Suspense fallback={null}>
            <KeyboardHelpModal isOpen={showHelpModal} onClose={() => setShowHelpModal(false)} />
          </Suspense>
        )}

        {showCommandPalette && (
          <Suspense fallback={null}>
            <CommandPalette
              isOpen={showCommandPalette}
              onClose={() => setShowCommandPalette(false)}
              taskList={taskList}
              isFocusActive={isFocusActive}
              isBeginnerMode={isBeginnerMode}
              onNavigate={(tab) => {
                setActiveTab(tab);
                if (tab === "analytics") requestAnalytics();
              }}
              onStartFocus={handleStartFirstFocus}
              onStopFocus={() => handlePauseFocus()}
              onToggleTheme={toggleThemeMode}
              onToggleOrbit={() => handleModeTransition(currentMode === "orbit" ? "dashboard" : "orbit")}
              onNewTask={() => {
                setActiveTab("tasks");
                setTimeout(() => {
                  window.dispatchEvent(new KeyboardEvent("keydown", { key: "n", ctrlKey: true }));
                }, 60);
              }}
              onOpenHelp={() => setShowHelpModal(true)}
              onBackupDb={() => window.electronAPI.sendTaskAction("backupDatabase")}
              onExportCsv={() => {
                window.electronAPI.sendTaskAction("exportLogs");
                triggerToast("success", "Focus logs exported to Desktop CSV.");
              }}
            />
          </Suspense>
        )}

        {isFocusActive && monitorUpdate && !monitorUpdate.isOnTask && overlayDismissedApp !== monitorUpdate.appName && (
          <FocusModeOverlay
            activeTask={activeTask}
            monitorUpdate={monitorUpdate}
            focusMessages={focusMessages}
            onDismiss={() => setOverlayDismissedApp(monitorUpdate.appName)}
            onPauseFocus={() => handlePauseFocus()}
          />
        )}

        {!isBeginnerMode && <RemindersOverlay />}
      </main>
    </div>
  );
}
