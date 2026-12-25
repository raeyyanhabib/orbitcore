# OrbitCore Performance & Budgets

## How to Measure
```powershell
# 1. Generate 200 tasks / 200k logs benchmark DB
python scripts/seed_perf_db.py

# 2. Measure Python import times
python -X importtime server/monitor.py < NUL

# 3. Run app with startup marks & 30s memory metrics
$env:ORBIT_PERF="1"; npm run build; npm start

# 4. Run against benchmark DB
$env:ORBIT_PERF="1"; $env:ORBIT_DB_PATH="$env:TEMP\orbit_perf.db"; npm start
```

## Checkpoints & Budgets
| Checkpoint | Pre-Refactor | Target | Measured |
|---|---|---|---|
| `app-ready` | — | < 300 ms | 52 ms (`ORBIT_PERF=1`) |
| `dashboard-created` | — | < 300 ms | 105 ms (`ORBIT_PERF=1`) |
| `python-db-ready` (from spawn) | — | < 500 ms | 399 ms (`ORBIT_PERF=1`) |
| Main JS chunk (minified) | 822.83 KB | < 350 KB | **322.70 KB** (92.51 KB gzip) |
| Main CSS bundle (minified) | — | < 70 KB | **60.21 KB** (22.90 KB gzip) |
| `OrbitPage` lazy chunk | — | Lazy only | 526.50 KB (134.04 KB gzip) |
| `CommandPalette` lazy chunk | — | Lazy only | 5.03 KB |
| `AnalyticsPage` lazy chunk | — | Lazy only | 9.88 KB |
| `getTaskList(100, 0)` (200 tasks / 200k logs) | — | < 10 ms | **0.51 ms** avg (0.45–0.71 ms) |
| `getAnalytics(7)` (200k rows) | — | < 30 ms | **6.57 ms** avg (5.90–7.33 ms) |
| `getAnalytics(30)` (200k rows) | — | < 30 ms | **9.11 ms** avg (8.11–10.32 ms) |
| `getDailyInsights()` (200k rows) | — | < 15 ms | **0.76 ms** avg (0.53–1.35 ms) |
| `backupDatabase` (`VACUUM INTO` + `quick_check`, 27.66 MB DB) | — | < 1000 ms | **355.6 ms** (26.20 MB output) |
| Unit & IPC contract test suite (`npm test`) | — | < 2 s | **0.17 s** (6/6 DB + IPC checks) |
| Virtual list DOM mount (100 tasks) | 100 nodes | < 25 nodes | **17 nodes** (via `VirtualTaskList`) |

> Benchmark DB seeded with `python scripts/seed_perf_db.py` (200 tasks, 200,000 `time_logs`, 18,154 `daily_focus` rollup rows, 27.66 MB WAL database).

## Implemented Optimizations
- **Startup & Offline Assets**: Removed 350 ms splash, code-split `three` / `OrbitPage`, `AnalyticsPage`, and all modals (`CommandPalette`, `KeyboardHelpModal`, `AppSelectionModal`, `FirstRunModal`); replaced Google Fonts & Material Symbols CDN with self-hosted `Plus Jakarta Sans`, bundled `JetBrains Mono`, and tree-shaken `lucide-react` SVG icons; removed unused `chart.js` / `react-chartjs-2`; lazy Python imports (`duckduckgo_search`, `win32*`/`psutil`); single `getBootstrap` round trip; on-demand Analytics (60 s TTL); deferred Reminders (60 s delay); daily off-critical-path log pruning.
- **Main Process**: Buffered async log writer (1 s flush), async PowerShell desktop pin (`pin_orbit.ps1`), async file dialogs, visibility-aware IPC broadcasting, `backend-ready` action queue, single cached `Tray` icon (explicit `tray.destroy()` on quit), and safe `--hidden` startup launch.
- **IPC & SQLite**: Paginated slim `tasks-page` + delta `task-upserted`/`tasks-removed` (+ full `task-detail` on `editTask`), state-change `monitor-update` + 15 s `focus-tick` + smart 15 s `heartbeat`, single-writer `DBWorker`, `daily_focus` rollup table (`user_version = 2`), sargable date predicates, and online `VACUUM INTO` + `PRAGMA quick_check` backup.
- **Renderer & Three.js**: Isolated `FocusStatusBar` (with Pomodoro `free` / `25/5` / `50/10` timer), virtualized `VirtualTaskList` (17/100 mounted rows), `DashboardSkeleton`, memoized `TaskRow`, native `<dialog>` modals (`overscroll-behavior: contain`), `scaleX`/transform-only toast animations, fixed duplicate starfield (3 layers), rAF-throttled hover raycasting, `visibilitychange` pause, and 50-planet cap.
