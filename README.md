# OrbitCore

Local-first Windows focus engine and task tracker built with **Electron 42**, **React 19**, **Three.js**, **Python**, and **SQLite (WAL)**.

## Key Features
- **Today & Daily Review**: Keyboard-first task capture (`Ctrl+N`), priority badges with redundant icons, Quick Wins (`Ctrl+Q`), and a daily review checklist with streak tracking.
- **3D Orbit Mode (`Ctrl+O`)**: Frameless translucent solar-system widget capped at 30 FPS with automatic visibility pause.
- **Active Window Focus Monitor**: Single-writer SQLite WAL backend tracking approved apps, state-change IPC updates, and configurable auto-stop / inactivity pause.
- **Analytics**: Fast rollup-backed (`daily_focus`) 30-day heatmap, completion rate, streak, and CSV export.
- **6 Accessible Themes**: 3 dark (`dark-teal`, `dark-purple`, `dark-orange`) and 3 WCAG 2.2 AA light (`light-teal`, `light-purple`, `light-orange`) themes.

## Prerequisites
- **Node.js** ≥ 20
- **Python** ≥ 3.10 (`pywin32`, `psutil`, optional `duckduckgo-search`)

## Setup & Commands
```powershell
npm install
pip install pywin32 psutil duckduckgo-search

# Production build & run (loads dist/index.html)
npm run build
npm start

# Development with Vite HMR + Electron
npm run dev:all

# Performance profiling run
$env:ORBIT_PERF="1"; npm start
```

## Project Structure
```
orbitcore/
├── src/
│   ├── main/main.js              # Electron main process, IPC router, async logger
│   ├── preload/preload.js        # Whitelisted contextBridge API
│   ├── backend/
│   │   ├── monitor.py            # Python stdio monitor, lazy imports, focus loop
│   │   ├── dbworker.py           # Single-writer SQLite worker thread
│   │   └── db.py                 # WAL schema, migrations (user_version), rollups
│   └── renderer/
│       ├── main.jsx              # React entry & error boundary
│       ├── App.jsx               # Lazy-loaded views & keyed task store
│       ├── themes.js             # 6 light/dark palettes
│       ├── constants/priority.js # Three.js hex colors & accessible badge config
│       ├── styles/               # tokens.css & accessibility.css
│       └── components/           # DashboardView, TaskRow, FocusStatusBar, OrbitView, AnalyticsView, SettingsView, DailyReviewSection, Overlays
├── scripts/seed_perf_db.py       # Generates 200 tasks / 200k logs benchmark DB
└── docs/
    ├── ARCHITECTURE.md           # Process graph, IPC contract, DB schema
    ├── DESIGN_SYSTEM.md          # Tokens, WCAG AA contrast, keyboard shortcuts
    ├── PRODUCT.md                # Personas, feature status, roadmap
    └── PERFORMANCE.md            # Benchmarks, checkpoints, budgets
```
