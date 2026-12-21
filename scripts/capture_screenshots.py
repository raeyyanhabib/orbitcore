# scripts/capture_screenshots.py
# Captures 6 high-resolution screenshots of OrbitCore's live built UI (dist/)
# using Playwright Chromium and a realistic window.electronAPI mock.

import os
import subprocess
import time
import urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "docs", "screenshots")
PORT = 4173
BASE_URL = f"http://localhost:{PORT}"

MOCK_API_SCRIPT = r"""
(() => {
  const listeners = new Map();
  const tasks = [
    {
      id: 1,
      title: "Finish Distributed Systems Lab 4",
      description: "Implement Raft leader election and verify failover tests.",
      notes: "Re-run with chaos latency enabled.",
      priority: "High",
      tags: '["cs401","systems"]',
      type: "One-Time",
      target_apps: "code.exe,windowsterminal.exe",
      color: "#FF6464",
      deadline: new Date(Date.now() + 6 * 3600 * 1000).toISOString(),
      is_completed: 0,
      created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString()
    },
    {
      id: 2,
      title: "Refactor SQLite WAL Migration Tests",
      description: "Verify user_version = 2 backfill and partial deadline index.",
      notes: "",
      priority: "High",
      tags: '["sqlite","backend"]',
      type: "One-Time",
      target_apps: "code.exe",
      color: "#FF6464",
      deadline: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
      is_completed: 0,
      created_at: new Date(Date.now() - 4 * 3600 * 1000).toISOString()
    },
    {
      id: 3,
      title: "Prepare Architecture Review Deck",
      description: "Summarize IPC batching, single-writer DBWorker, and memory budgets.",
      notes: "",
      priority: "Medium",
      tags: '["docs","review"]',
      type: "One-Time",
      target_apps: "powerpnt.exe,code.exe",
      color: "#F0A36E",
      deadline: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
      is_completed: 0,
      created_at: new Date(Date.now() - 6 * 3600 * 1000).toISOString()
    },
    {
      id: 4,
      title: "Review React 19 Memoization PR",
      description: "Confirm TaskRow stays isolated from FocusStatusBar timer ticks.",
      notes: "",
      priority: "Medium",
      tags: '["frontend","perf"]',
      type: "Daily",
      target_apps: "code.exe,chrome.exe",
      color: "#F0A36E",
      deadline: null,
      is_completed: 0,
      created_at: new Date(Date.now() - 9 * 3600 * 1000).toISOString()
    },
    {
      id: 5,
      title: "Document IPC Batching Benchmarks",
      description: "Record ORBIT_PERF=1 timings on the 200k-log seed database.",
      notes: "",
      priority: "Low",
      tags: '["perf","metrics"]',
      type: "One-Time",
      target_apps: "obsidian.exe,windowsterminal.exe",
      color: "#6BD8CB",
      deadline: new Date(Date.now() + 96 * 3600 * 1000).toISOString(),
      is_completed: 0,
      created_at: new Date(Date.now() - 12 * 3600 * 1000).toISOString()
    },
    {
      id: 6,
      title: "Fix Three.js Raycasting Throttle",
      description: "Ensure hover checks only run inside rAF when mouseDirty is set.",
      notes: "",
      priority: "Low",
      tags: '["webgl","orbit"]',
      type: "Recurring",
      target_apps: "code.exe",
      color: "#6BD8CB",
      deadline: null,
      is_completed: 0,
      created_at: new Date(Date.now() - 18 * 3600 * 1000).toISOString()
    }
  ];

  const settings = {
    firstRunComplete: "true",
    beginnerMode: "false",
    autoStopMinutes: "120",
    orbitSunSize: "120",
    orbitPlanetSize: "1.2",
    orbitOpacity: "0.85",
    orbitDisplayMode: "overlay",
    orbitHoverDefault: "true",
    checkInterval: "3",
    researchEnabled: "true",
    retentionDays: "90",
    userName: "Raeyyan",
    userAge: "21",
    userOccupation: "Student"
  };

  const intensities = [
    1, 2, 0, 2, 3, 2, 1, 0, 3, 3,
    2, 1, 2, 3, 0, 2, 2, 3, 1, 2,
    0, 1, 3, 2, 3, 2, 1, 2, 3, 3
  ];
  const heatMap = intensities.map((intensity, i) => ({
    date: `Day ${i + 1}`,
    intensity,
    hours: intensity === 0 ? 0 : +(intensity * 1.4).toFixed(1)
  }));

  const analyticsData = {
    totalTasks: 18,
    completedTasks: 14,
    streak: 6,
    onTaskSeconds: 18720,
    offTaskSeconds: 2760,
    heatMap,
    taskTimeData: [
      { title: "Finish Distributed Systems Lab 4", hours: 5.4 },
      { title: "Refactor SQLite WAL Migration Tests", hours: 3.8 },
      { title: "Prepare Architecture Review Deck", hours: 2.6 },
      { title: "Review React 19 Memoization PR", hours: 1.9 }
    ],
    insights: {
      peakHour: 10,
      topTask: "Finish Distributed Systems Lab 4",
      distractionCount: 2
    }
  };

  function emit(channel, data) {
    const cb = listeners.get(channel);
    if (cb) cb(data);
  }

  window.electronAPI = {
    sendTaskAction: (action, payload = {}) => {
      if (action === "getBootstrap") {
        setTimeout(() => {
          emit("bootstrap", {
            tasksPage: { items: tasks, total: tasks.length, offset: 0 },
            settings
          });
          emit("focus-started", { taskId: 1, task: tasks[0] });
          emit("focus-tick", { onTaskSecondsDelta: 12240 });
          emit("monitor-update", { appName: "code.exe", isOnTask: true });
        }, 40);
      } else if (action === "getAnalytics") {
        setTimeout(() => emit("analytics-data", analyticsData), 40);
      } else if (action === "getFocusMessages") {
        setTimeout(() => emit("focus-messages", ["Stay locked in on your active task."]), 20);
      } else if (action === "startFocus") {
        const t = tasks.find((x) => x.id === payload.taskId) || tasks[0];
        emit("focus-started", { taskId: t.id, task: t });
      } else if (action === "stopFocus") {
        emit("focus-stopped", {});
      } else if (action === "saveSetting" && payload.key) {
        settings[payload.key] = String(payload.value);
        emit("settings-map", { ...settings });
      } else if (action === "getTask") {
        const t = tasks.find((x) => x.id === payload.taskId);
        if (t) emit("task-detail", { task: t });
      } else if (action === "getTaskTimeBreakdown") {
        emit("task-time-breakdown", { taskId: payload.taskId, onTaskSeconds: 5400, offTaskSeconds: 420 });
      } else if (action === "getResearch") {
        emit("research-complete", { taskId: payload.taskId, tips: { summary: "Break complex work into 45-minute focused sprints.", actionableTips: ["Mute non-urgent chat channels"], bestPractices: ["Write failing tests first"] } });
      }
    },
    onReceiveFromMain: (channel, cb) => {
      listeners.set(channel, cb);
    },
    writeLogEntry: () => {},
    openLogFile: () => {},
    getDataDirectory: () => Promise.resolve("C:\\Users\\Demo\\AppData\\Roaming\\orbitcore")
  };
})();
"""


def wait_for_server(url, timeout=20):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1):
                return
        except Exception:
            time.sleep(0.3)
    raise RuntimeError(f"Preview server did not start at {url}")


def wait_settle(page, ms=800):
    page.evaluate("() => document.fonts.ready")
    page.wait_for_timeout(ms)


def capture_all():
    os.makedirs(OUT_DIR, exist_ok=True)

    server = subprocess.Popen(
        ["npx.cmd", "vite", "preview", "--port", str(PORT), "--strictPort"],
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        wait_for_server(BASE_URL)
        with sync_playwright() as p:
            browser = p.chromium.launch(
                args=[
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-unsafe-swiftshader",
                ]
            )

            # 1–4: Dark Teal theme captures
            context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1.5)
            context.add_init_script("localStorage.setItem('orbitcore-theme-name', 'dark-teal'); localStorage.setItem('orbit_panel_active_tasks', 'true'); localStorage.setItem('orbit_panel_daily_review', 'true'); localStorage.setItem('orbit_panel_daily_insights', 'false');")
            context.add_init_script(MOCK_API_SCRIPT)
            page = context.new_page()
            page.goto(BASE_URL, wait_until="networkidle")
            wait_settle(page, 900)

            # 01: Today Dashboard (dark-teal)
            page.screenshot(path=os.path.join(OUT_DIR, "01-today-dashboard.png"))
            print("Captured 01-today-dashboard.png")

            # 02: Quick-Capture expanded + Daily Insights expanded
            page.locator("#task-title").click()
            page.locator("#task-title").fill("Ship v1.1 keyboard navigation polish")
            page.get_by_role("button", name="Daily Insights").click()
            wait_settle(page, 600)
            page.screenshot(path=os.path.join(OUT_DIR, "02-quick-capture-insights.png"))
            print("Captured 02-quick-capture-insights.png")

            # 03: Analytics Dashboard
            page.get_by_role("button", name="Analytics").click()
            wait_settle(page, 900)
            page.screenshot(path=os.path.join(OUT_DIR, "03-analytics-dashboard.png"))
            print("Captured 03-analytics-dashboard.png")

            # 04: Settings & Themes (6 theme swatches + monospace sliders)
            page.get_by_role("button", name="Settings").click()
            wait_settle(page, 700)
            page.screenshot(path=os.path.join(OUT_DIR, "04-settings-themes.png"))
            print("Captured 04-settings-themes.png")
            context.close()

            # 05: Light Teal WCAG 2.2 AA theme
            ctx_light = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1.5)
            ctx_light.add_init_script("localStorage.setItem('orbitcore-theme-name', 'light-teal'); localStorage.setItem('orbit_panel_active_tasks', 'true'); localStorage.setItem('orbit_panel_daily_review', 'true'); localStorage.setItem('orbit_panel_daily_insights', 'false');")
            ctx_light.add_init_script(MOCK_API_SCRIPT)
            page_light = ctx_light.new_page()
            page_light.goto(BASE_URL, wait_until="networkidle")
            wait_settle(page_light, 900)
            page_light.screenshot(path=os.path.join(OUT_DIR, "05-light-theme-today.png"))
            print("Captured 05-light-theme-today.png")
            ctx_light.close()

            # 06: 3D Solar Orbit Mode (WebGL)
            ctx_orbit = browser.new_context(viewport={"width": 1000, "height": 720}, device_scale_factor=1.5)
            ctx_orbit.add_init_script("localStorage.setItem('orbitcore-theme-name', 'dark-teal');")
            ctx_orbit.add_init_script(MOCK_API_SCRIPT)
            page_orbit = ctx_orbit.new_page()
            page_orbit.goto(f"{BASE_URL}/#orbit", wait_until="networkidle")
            wait_settle(page_orbit, 1800)
            page_orbit.screenshot(path=os.path.join(OUT_DIR, "06-orbit-3d-mode.png"))
            print("Captured 06-orbit-3d-mode.png")
            ctx_orbit.close()

            browser.close()
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except Exception:
            server.kill()


if __name__ == "__main__":
    capture_all()
