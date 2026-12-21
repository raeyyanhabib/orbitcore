# OrbitCore

Local-first Windows focus engine and task tracker built with **Electron 42**, **React 19**, **Three.js**, **Python**, and **SQLite (WAL)**.

![OrbitCore Today Dashboard](docs/screenshots/01-today-dashboard.png)

## Key Features
- **Today & Daily Review**: Keyboard-first quick capture (`Ctrl+N`), priority badges with redundant icons, Quick Wins (`Ctrl+Q`), and a daily review checklist with streak tracking.
- **Active Window Focus Monitor**: Single-writer SQLite WAL backend tracking approved apps, state-change IPC updates, advisory / hard-block alerts, and configurable auto-stop & 30-min inactivity pause.
- **Rollup-Backed Analytics**: Unified 3-column summary strip (`Focus Time Today`, `Task Completion`, `Current Streak`), 30-day heatmap (`daily_focus` rollup), On-Task vs Off-Task ratio, and CSV export.
- **3D Solar Orbit Mode (`Ctrl+O`)**: Frameless translucent solar-system widget capped at 30 FPS with rAF-throttled raycasting, visibility pause, and a 50-planet cap.
- **6 WCAG 2.2 AA Themes & Offline Fonts**: 3 dark (`dark-teal`, `dark-purple`, `dark-orange`) and 3 light (`light-teal`, `light-purple`, `light-orange`) themes with self-hosted `Plus Jakarta Sans` and bundled `JetBrains Mono`.

## Screenshots

| Analytics Dashboard | Settings & 6 Themes |
| --- | --- |
| ![Analytics Dashboard](docs/screenshots/03-analytics-dashboard.png) | ![Settings and Themes](docs/screenshots/04-settings-themes.png) |

| Light Teal Theme | 3D Solar Orbit Mode |
| --- | --- |
| ![Light Theme Today](docs/screenshots/05-light-theme-today.png) | ![3D Orbit Mode](docs/screenshots/06-orbit-3d-mode.png) |

## Prerequisites
- **Node.js** ≥ 20
- **Python** ≥ 3.10 (`pywin32`, `psutil`, optional `duckduckgo-search`)

## Setup & Commands
```powershell
npm install
pip install -r server/requirements.txt

# Production build & run (loads dist/index.html)
npm run build
npm start

# Development with Vite HMR + Electron
npm run dev:all

# Performance profiling run
$env:ORBIT_PERF="1"; npm start

# Regenerate screenshots & presentation deck
python scripts/capture_screenshots.py
python scripts/generate_presentation.py
```

## Project Structure
```text
orbitcore/
├── docs/
│   ├── screenshots/                # Zero-padded captures (01–06)
│   ├── ARCHITECTURE.md             # Process graph, IPC contract, DB schema
│   ├── DESIGN_SYSTEM.md            # Tokens, WCAG AA contrast, keyboard shortcuts
│   ├── OrbitCore_Presentation.pptx # 14-slide monochrome + orange project deck
│   ├── PERFORMANCE.md              # Benchmarks, checkpoints, budgets
│   ├── PRODUCT.md                  # Personas, feature status, roadmap
│   └── PROJECT_CONVENTION.md       # Naming, layout, and accessibility rules
├── electron/
│   ├── main.js                     # Electron main process, IPC router, async logger
│   └── preload.js                  # Whitelisted contextBridge API
├── public/
│   ├── fonts/                      # Self-hosted Plus Jakarta Sans + fonts.css
│   ├── reminders/                  # 25 local reminder text files
│   ├── favicon.svg                 # App icon
│   └── og-preview.svg              # Social preview image (1200×630)
├── scripts/
│   ├── build-python.bat            # PyInstaller build script
│   ├── capture_screenshots.py      # Playwright UI screenshot capture
│   ├── generate_presentation.py    # 14-slide PowerPoint generator
│   └── seed_perf_db.py             # Generates 200 tasks / 200k logs benchmark DB
├── server/
│   ├── db.py                       # WAL schema, migrations (user_version = 2), rollups
│   ├── dbworker.py                 # Single-writer SQLite worker thread
│   ├── monitor.py                  # Python stdio monitor, lazy imports, focus loop
│   └── requirements.txt            # Backend Python dependencies
├── src/
│   ├── components/
│   │   ├── layout/                 # FocusStatusBar, FocusModeOverlay, RemindersOverlay
│   │   └── ui/                     # TaskRow, CollapsiblePanel, DailyReviewSection, modals
│   ├── data/                       # themes.js, priority.js
│   ├── hooks/                      # useTheme.js
│   ├── pages/                      # DashboardPage, AnalyticsPage, SettingsPage, OrbitPage
│   ├── services/                   # electronBridge.js
│   ├── styles/                     # tokens.css, accessibility.css, fonts.css
│   ├── App.jsx                     # Navigation, lazy-loaded views, keyed task store
│   ├── index.css                   # Tailwind layers & shared utilities
│   └── main.jsx                    # React mount, JetBrains Mono & error boundary
├── electron-builder.json           # NSIS + portable packaging config
├── index.html                      # HTML shell, CSP, offline fonts, SEO/OG tags
├── package.json                    # Scripts & dependencies (main: electron/main.js)
├── PROJECT_MAP.md                  # Single-file architecture map
└── vite.config.js                  # Vite 8 build config (base: "./")
```

## Core IPC Reference
| Action (`src/` → `electron/preload.js`) | Handler | Response Channel(s) |
| --- | --- | --- |
| `getBootstrap` | `server/monitor.py` | `bootstrap` (`{tasksPage, settings}`) |
| `getTaskList` | `server/monitor.py` | `tasks-page` (`{items, total, offset}`) |
| `createTask` | `server/monitor.py` | `task-created`, `task-upserted` |
| `startFocus` / `stopFocus` | `server/monitor.py` | `focus-started`, `focus-stopped`, `monitor-update`, `focus-tick` |
| `getAnalytics` | `server/monitor.py` | `analytics-data` |
| `saveSetting` | `server/monitor.py` | `settings-map` |
