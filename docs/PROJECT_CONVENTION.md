# OrbitCore Project Conventions

## Folder Layout
- **`electron/`** — Desktop shell (`main.js` process lifecycle & IPC router, `preload.js` whitelisted `contextBridge`).
- **`server/`** — Local Python backend and SQLite WAL layer (`monitor.py`, `dbworker.py`, `db.py`, `requirements.txt`).
- **`src/`** — React 19 frontend organized by responsibility:
  - `src/components/layout/` — App chrome and persistent overlays (`FocusStatusBar`, `FocusModeOverlay`, `RemindersOverlay`).
  - `src/components/ui/` — Reusable primitives (`TaskRow`, `CollapsiblePanel`, `DailyReviewSection`, modals).
  - `src/pages/` — Feature views (`DashboardPage`, `AnalyticsPage`, `SettingsPage`, `OrbitPage`).
  - `src/data/` — Static configuration and palettes (`themes.js`, `priority.js`).
  - `src/hooks/` — Shared React hooks (`useTheme.js`).
  - `src/services/` — IPC client wrappers (`electronBridge.js`).
  - `src/styles/` — Design tokens (`tokens.css`) and accessibility layer (`accessibility.css`).
- **`public/`** — Verbatim static assets copied into `dist/` (`fonts/`, `favicon.svg`, `og-preview.svg`, `reminders/`).
- **`docs/`** — Architecture, design system, performance budgets, product spec, screenshots (`01-*.png`..`06-*.png`), and presentation deck.
- **`scripts/`** — Build helpers, benchmark DB seeder, screenshot capture, and slide deck generator.

## Naming & Code Rules
- **Page components**: PascalCase ending in `Page.jsx` (`DashboardPage.jsx`, `AnalyticsPage.jsx`, `SettingsPage.jsx`, `OrbitPage.jsx`).
- **Screenshots**: Zero-padded numeric prefix in flow order (`01-today-dashboard.png`, `02-quick-capture-insights.png`, ...).
- **Terminology**: Always use **"task" / "tasks"** in UI copy (never "mission").
- **IPC 3-Point Sync**: Any new/changed action or channel must update `electron/preload.js`, `server/monitor.py`, and the `src/` call site together.

## Security & Accessibility Baseline
- Keep `contextIsolation: true`, `nodeIntegration: false`, parameterized SQL, and `EDITABLE_TASK_FIELDS` column whitelisting.
- Offline-bundled typography: `Plus Jakarta Sans` (`public/fonts/fonts.css`) + `JetBrains Mono` (`@fontsource/jetbrains-mono`).
- Tabular monospace (`.font-mono-num`) on timers, streaks, percentages, slider readouts, and `<kbd>` badges.
- WCAG 2.2 AA contrast across all 6 themes, `>= 44×44px` interactive hit targets, instant `:focus-visible` outlines, no `transition: all`, and `@media (prefers-reduced-motion: reduce)`.
