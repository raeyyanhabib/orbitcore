# OrbitCore Performance & Budgets

## How to Measure
```powershell
# 1. Generate 200 tasks / 200k logs benchmark DB
python scripts/seed_perf_db.py

# 2. Measure Python import times
python -X importtime src/backend/monitor.py < NUL

# 3. Run app with startup marks & 30s memory metrics
$env:ORBIT_PERF="1"; npm run build; npm start

# 4. Run against benchmark DB
$env:ORBIT_PERF="1"; $env:ORBIT_DB_PATH="$env:TEMP\orbit_perf.db"; npm start
```

## Checkpoints & Budgets
| Checkpoint | Pre-Refactor | Target | Post-Refactor (Fill after `ORBIT_PERF=1`) |
|---|---|---|---|
| `app-ready` | — | < 300 ms | _pending_ |
| `dashboard-ready-to-show` (prod) | — | < 900 ms | _pending_ |
| `renderer-first-tasks` | — | < 1200 ms | _pending_ |
| `python-db-ready` (from spawn) | — | < 500 ms | _pending_ |
| Main JS chunk (minified) | 822.83 KB | < 350 KB | _pending_ |
| Orbit Mode total RSS | — | < 150 MB | _pending_ |
| `getAnalytics` (200k rows) | — | < 30 ms | _pending_ |
| Renderer commits/min while focusing | ~60+/min | ≤ 6/min | _pending_ |
| Idle CPU (focus active, dashboard hidden) | — | < 2% | _pending_ |

## Implemented Optimizations
- **Startup**: Removed 350 ms splash, code-split `three` & `chart.js` chunks, lazy Python imports (`duckduckgo_search`, `win32*`/`psutil`), single `getBootstrap` round trip, on-demand Analytics (60 s TTL), deferred Reminders (60 s delay), and daily off-critical-path log pruning.
- **Main Process**: Buffered async log writer (1 s flush), async PowerShell desktop pin (`pin_orbit.ps1`), async file dialogs, visibility-aware IPC broadcasting, and `backend-ready` action queue.
- **IPC & SQLite**: Paginated slim `tasks-page` + delta `task-upserted`/`tasks-removed`, state-change `monitor-update` + 15 s `focus-tick` + smart 15 s `heartbeat`, single-writer `DBWorker`, `daily_focus` rollup table (`user_version = 2`), and sargable date predicates.
- **Renderer & Three.js**: Isolated `FocusStatusBar`, memoized `TaskRow`, fixed duplicate starfield (3 layers), rAF-throttled hover raycasting, `visibilitychange` pause, and 50-planet cap.
