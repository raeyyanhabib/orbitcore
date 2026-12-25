# OrbitCore Architecture & IPC Reference

## System Overview
```mermaid
flowchart LR
    R1["Dashboard Window (React 19)"] <-->|contextBridge IPC| M["Electron Main (main.js)"]
    R2["Orbit 3D Window (Three.js)"] <-->|contextBridge IPC| M
    M <-->|NDJSON stdin/stdout| P["Python Monitor (monitor.py)"]
    P <-->|queue.Queue| W["DBWorker (dbworker.py)"]
    W <-->|Single WAL Connection| DB[("SQLite (orbit_tracker.db)")]
```

## Startup, Tray & Window Lifecycle
1. `electron/main.js` resolves `dbFilePath` / `logFilePath` (honoring `ORBIT_DB_PATH` and `config.json`), creates the Dashboard `BrowserWindow` (loading `ELECTRON_START_URL` in dev or `dist/index.html` by default; starts hidden when launched with `--hidden` / `wasOpenedAtLogin`), creates a single cached System `Tray` icon, and spawns `server/monitor.py --db ... --log ...`.
2. `server/monitor.py` starts `DBWorker`, runs `createTables()` + versioned migrations, primes cached settings, emits `backend-ready` + initial `bootstrap` (`{tasksPage, settings}`), and schedules a deferred daily `pruneOldLogs` thread.
3. `electron/main.js` queues renderer actions until `backend-ready`, syncs `minimizeToTray` from `bootstrap` / `settings-map`, and flushes queued actions.
4. Closing Dashboard hides to tray when `minimizeToTray` is enabled. Switching between Dashboard and Orbit (`changeMode`) hides windows instead of destroying them to avoid WebGL context churn. Only `before-quit` destroys the tray, terminates Python, and flushes buffered logs synchronously.

## SQLite Schema (`PRAGMA user_version = 2`)
- **`tasks`**: `id, title, description, notes, priority, tags, type, interval_days, target_apps, color, deadline, is_completed, created_at, completed_at` (indexed on `is_completed`, `created_at`, and partial `deadline WHERE is_completed = 0`).
- **`time_logs`**: `id, task_id, timestamp, duration_seconds, is_on_task, app_name, window_title` (indexed on `task_id`, `timestamp`, and `(task_id, timestamp)`).
- **`daily_focus`**: `(day, task_id) PRIMARY KEY, on_sec, off_sec` — updated atomically inside `logTimeSpentBatch` for fast O(days × tasks) analytics.
- **`web_research`**: `id, task_id UNIQUE, tips, updated_at`.
- **`settings`**: `key PRIMARY KEY, value`.
- **Safe Online Backups**: `db.backupDatabase()` uses `VACUUM INTO` (safe while WAL is active) followed by read-only `PRAGMA quick_check` verification.

## Authoritative IPC Reference (`preload.js` ↔ `main.js` ↔ `monitor.py`)

### Renderer → Main / Python (`allowedActions`)
| Action | Handler | Response Channel(s) |
|---|---|---|
| `getBootstrap` | `monitor.py` | `bootstrap` (`{tasksPage, settings}`) |
| `getTaskList` | `monitor.py` | `tasks-page` (`{items, total, offset}`) |
| `getTask` | `monitor.py` | `task-detail` (`{task}`) |
| `getAllTasks` | `monitor.py` | `tasks-list` (legacy compat) |
| `createTask` | `monitor.py` | `task-created`, `task-upserted`, async `research-complete` |
| `editTask` | `monitor.py` | `task-upserted` (slim), `task-detail` (full with `description`/`notes`) |
| `completeTask` / `deleteTask` | `monitor.py` | `tasks-removed`, optional `focus-stopped` |
| `batchCompleteTasks` / `batchDeleteTasks` | `monitor.py` | `tasks-removed`, optional `focus-stopped` |
| `startFocus` / `stopFocus` | `monitor.py` | `focus-started` / `focus-stopped`, `monitor-update`, `focus-tick`, `focus-intervention` |
| `getSettings` / `saveSetting` | `monitor.py` | `settings-map` |
| `getAnalytics` | `monitor.py` | `analytics-data` (cached per `dayRange`) |
| `getResearch` / `getTaskTimeBreakdown` | `monitor.py` | `research-complete` / `task-time-breakdown` |
| `backupDatabase` → `backupDatabaseFile` | `main.js` + `monitor.py` | `database-backed-up` |
| `exportLogs` / `exportSettings` / `importSettings` | `main.js` + `monitor.py` | `settings-exported` / `settings-imported` |
| `set-login-item` / `set-minimize-to-tray` | `main.js` | `login-item-status` |
| `changeMode` / `toggle-orbit-hover` / `set-orbit-opacity` / `set-orbit-display-mode` | `main.js` | `orbit-hover-status` |
| `getFocusMessages` / `getRunningApps` / `getDataDirectory` | `main.js` | `focus-messages` / `running-apps` / `data-directory` |

## Testing & Verification
- **`scripts/verify_contracts.mjs`**: Zero-dep Node ESM check enforcing 3-point IPC sync across `preload.js`, `main.js`, `monitor.py`, and `src/`.
- **`server/tests/test_db.py`**: Zero-dep Python stdlib `unittest` suite covering migrations, `EDITABLE_TASK_FIELDS`, `logTimeSpentBatch` rollups, `VACUUM INTO` backups, and `DBWorker` thread safety.
- **`.github/workflows/ci.yml`**: Runs `npm ci`, `npm run build`, `node --check`, `py_compile`, and `npm test` on every push/PR (`ubuntu-latest`).

## Themes (`src/data/themes.js`)
- Dark: `dark-teal` (Deep Teal), `dark-purple` (Midnight Purple), `dark-orange` (Warm Sunset)
- Light: `light-teal` (Light Teal), `light-purple` (Light Lavender), `light-orange` (Light Warm)
