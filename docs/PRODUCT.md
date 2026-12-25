# OrbitCore Product Spec & Roadmap

## Target Personas
1. **Primary — Student / CS Undergrad**: Values clean organization, deep focus without AI crutches, rapid daily task capture, and reflection on real focus metrics.
2. **Secondary — Junior Engineer**: Works 8-hour days with frequent context switches; needs quick capture, priority triage, and a 5-minute daily review habit.

## Current Feature Status
- [x] Local-first Windows desktop app (Electron + React 19 + Python SQLite WAL) with 100% offline fonts & SVG icons (`lucide-react`)
- [x] Today view with collapsible Create Task, full inline editing (title, priority, type, deadline, tags, apps, notes), virtualized task list, search/tag filter/sort, and batch actions
- [x] Suggested tag chips (`#today`, `#waiting`, `#review`, `#blocked`) and tag filter pills
- [x] Command Palette (`Ctrl+K`) and native `<dialog>` modals across the app
- [x] Focus Sessions with target-app monitoring, Pomodoro interval modes (`free` / `25/5` / `50/10`), advisory/hard-block alerts, auto-stop & 30-min inactivity pause
- [x] Windows System Tray (`minimizeToTray`), safe `--hidden` startup launch, and online `VACUUM INTO` database backups
- [x] Sticky system-status bar (`Focus: [Task] · X min elapsed`) with `Esc` exit
- [x] Daily Review checklist, Top 3 Outcomes, streak counter, and Quick Wins (`Ctrl+Q`)
- [x] 3D Solar Orbit mini-widget (`Ctrl+O`) with 30 FPS cap, depth lighting, parallax, and visibility pause
- [x] Rollup-backed Analytics (heatmap, completion rate, top tasks, CSV export)
- [x] 6 WCAG 2.2 AA themes (3 dark, 3 light) + Beginner Mode + Keyboard Shortcuts (`?`)
- [x] Automated Python DB test suite (`server/tests/test_db.py`), IPC contract verifier (`scripts/verify_contracts.mjs`), and GitHub Actions CI (`.github/workflows/ci.yml`)

## Roadmap (Next)
- [ ] Projects sidebar (5–8 project limit)
- [ ] One-way Google Calendar export (read-only)
