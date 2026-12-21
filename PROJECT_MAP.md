# OrbitCore — Project Map

Single-file architecture and file index for quick onboarding and LLM context.

## Process Architecture
```text
React 19 Renderer (src/)
   └─ contextBridge (electron/preload.js)
        └─ Electron Main Process (electron/main.js)
             └─ NDJSON stdin/stdout
                  └─ Python Monitor (server/monitor.py)
                       └─ queue.Queue
                            └─ Single-Writer DBWorker (server/dbworker.py)
                                 └─ SQLite WAL (server/db.py → orbit_tracker.db)
```

## Directory Map
```text
orbitcore/
├── docs/
│   ├── screenshots/                # 01–06 real UI captures (1440×900)
│   ├── ARCHITECTURE.md             # Process graph, schema (user_version=2), IPC contract
│   ├── DESIGN_SYSTEM.md            # Tokens, typography, WCAG AA themes, shortcuts
│   ├── OrbitCore_Presentation.pptx # 14-slide monochrome + orange project deck
│   ├── PERFORMANCE.md              # ORBIT_PERF=1 benchmarks & budgets
│   ├── PRODUCT.md                  # Personas, feature status, roadmap
│   └── PROJECT_CONVENTION.md       # Naming, layout, IPC sync & a11y rules
├── electron/
│   ├── main.js                     # BrowserWindow lifecycle, IPC router, async logger
│   └── preload.js                  # Whitelisted contextBridge API
├── public/
│   ├── fonts/                      # Self-hosted Plus Jakarta Sans (400–700) + fonts.css
│   ├── reminders/                  # 25 local mindfulness/focus reminder text files
│   ├── favicon.svg                 # Vector orbit icon
│   └── og-preview.svg              # 1200×630 social preview SVG
├── scripts/
│   ├── build-python.bat            # PyInstaller build for server/monitor.py
│   ├── capture_screenshots.py      # Playwright screenshot capture against dist/
│   ├── generate_presentation.py    # python-pptx 14-slide generator
│   ├── orbiting.bat                # Dev convenience launcher
│   └── seed_perf_db.py             # Generates 200 tasks / 200k logs benchmark DB
├── server/
│   ├── db.py                       # SQLite WAL schema, migrations, analytics rollups
│   ├── dbworker.py                 # Single-writer worker thread over persistent conn
│   ├── monitor.py                  # Focus monitor loop, lazy win32/DDG imports, stdio IPC
│   └── requirements.txt            # Python dependencies
├── src/
│   ├── components/
│   │   ├── layout/                 # FocusStatusBar, FocusModeOverlay, RemindersOverlay
│   │   └── ui/                     # TaskRow, CollapsiblePanel, DailyReviewSection, modals
│   ├── data/                       # themes.js (6 palettes), priority.js (hex + badges)
│   ├── hooks/                      # useTheme.js
│   ├── pages/                      # DashboardPage, AnalyticsPage, SettingsPage, OrbitPage
│   ├── services/                   # electronBridge.js
│   ├── styles/                     # tokens.css, accessibility.css, fonts.css
│   ├── App.jsx                     # Navigation, lazy-loaded views, keyed task store
│   ├── index.css                   # Tailwind layers, utilities, button/label classes
│   └── main.jsx                    # React mount, JetBrains Mono imports, error boundary
├── electron-builder.json           # NSIS + portable packaging config
├── index.html                      # HTML shell, CSP, offline fonts, SEO/OG meta
├── package.json                    # Scripts & dependencies (main: electron/main.js)
├── PROJECT_MAP.md                  # This file
├── pyrightconfig.json              # Python extraPaths: ["server"]
├── README.md                       # Overview, screenshots, setup & IPC table
├── tailwind.config.js              # Theme tokens wired to CSS custom properties
└── vite.config.js                  # Vite 8 build (base: "./")
```

## Key IPC Contracts (Never Break)
- `getBootstrap` → `bootstrap` (`{tasksPage, settings}`)
- `getTaskList` → `tasks-page` (`{items, total, offset}`)
- `createTask` → `task-created`, `task-upserted`
- `startFocus` / `stopFocus` → `focus-started`, `focus-stopped`, `monitor-update`, `focus-tick`, `focus-intervention`
- `getAnalytics` → `analytics-data`
- `saveSetting` → `settings-map`
