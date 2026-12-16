---
name: orbitcore-perf
description: Optimizes OrbitCore (Electron + React 19 + Three.js + Python stdio subprocess + SQLite WAL). Enforces <150MB Orbit Mode RAM, 30 FPS rendering, non-blocking stdio IPC, and single-writer SQLite discipline.
---

# OrbitCore Performance & Reliability Skill

## Non-Negotiable Architecture Rules
1. **Measure First**: Establish a baseline (`ORBIT_PERF=1`, RSS memory in Orbit Mode, Three.js frame time, SQLite query ms, or IPC latency) before editing code.
2. **One Change at a Time**: Modify one subsystem per step, re-measure, and revert if gains are negligible or break functionality.
3. **IPC Contract Sync**: Whenever adding or modifying an IPC action/channel, update ALL THREE locations together:
   - `src/preload/preload.js` (`allowedActions` / `allowedChannels`)
   - `src/backend/monitor.py` (`ALLOWED_ACTIONS` / `handleIncomingActions`)
   - Renderer call sites (`App.jsx`, `DashboardView.jsx`, `AnalyticsView.jsx`, `OrbitView.jsx`)
   - Current batched/delta channels: `backend-ready`, `bootstrap`, `tasks-page`, `task-created`, `task-upserted`, `tasks-removed`, `task-detail`, `focus-tick`, `monitor-update`, `focus-intervention`, `analytics-data`.
4. **Preserve Security & Accessibility**: Never weaken `contextIsolation: true`, `nodeIntegration: false`, parameterized SQL queries, `EDITABLE_TASK_FIELDS` whitelisting, `:focus-visible` rings, or `@media (prefers-reduced-motion: reduce)`.

## Subsystem Checklists
- **Main (`src/main/main.js`)**: Hide windows on `changeMode`, use buffered async logging, async dialogs/PowerShell, visibility-aware `broadcast()`, and `backend-ready` action queuing.
- **Renderer (`OrbitView.jsx`, `App.jsx`, `DashboardView.jsx`, `FocusStatusBar.jsx`)**: Maintain 30 FPS cap + `visibilitychange` pause, keep `FocusStatusBar` timer isolated, memoize `TaskRow`, cap planets at 50, dispose WebGL assets cleanly.
- **Python (`src/backend/monitor.py`, `dbworker.py`, `db.py`)**: Keep lazy imports (`duckduckgo_search`, `win32*`/`psutil`), route all SQL through `DBWorker`, use `threading.Event` + session ID for focus loops, flush `time_logs` + `daily_focus` every 15s (and on stop/exit), and version migrations via `PRAGMA user_version`.
