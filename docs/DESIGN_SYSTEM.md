# OrbitCore Design System, Accessibility & Shortcuts

## Token Architecture, Offline Assets & Native Dialogs
- **`src/styles/tokens.css`**: Base palette, semantic status tokens (`--status-success`, `--status-error`, `--status-warning`, `--status-info`), glassmorphism depth tokens, focus ring tokens (`--focus-ring`, `--focus-ring-width`), and motion tokens (`--motion-fast: 120ms`, `--motion-base: 220ms`, `--motion-toast: 280ms`).
- **`src/styles/accessibility.css`**: `overflow-x: clip`, `:focus-visible` outlines, `.btn-focus`, `.reminder-toast`, `.success-checkmark`, native `dialog.orbit-dialog` / `:modal { overscroll-behavior: contain; }`, and `@media (prefers-reduced-motion: reduce)` fallbacks.
- **`src/components/ui/Icon.jsx`**: 100% offline, tree-shaken `lucide-react` adapter replacing Material Symbols CDN fonts (CSP locked to `'self'`).
- **`src/data/priority.js`**: Shared Three.js hex colors (`PRIORITY_HEX`) and accessible icon+label badges (`PRIORITY_BADGE`).
- **Native `<dialog>` Modals**: `CommandPalette` (`Ctrl+K`), `KeyboardHelpModal` (`?`), `AppSelectionModal`, `FirstRunModal`, and `FocusModeOverlay` use `.showModal()` for top-layer stacking, focus trapping, `Esc` dismissal, and `closedby` click-outside support (with JS fallback).

## WCAG 2.2 AA Contrast Compliance
- **Light Teal**: `--on-surface-variant: #334155` (≥ 4.5:1), `--outline: #64748B` (≥ 3.0:1), `--secondary: #C2410C`, `--tertiary: #15803D`.
- **Light Lavender**: `--on-surface-variant: #3B3340`, `--outline: #6E667A`.
- **Light Warm**: `--on-surface-variant: #43362C`, `--outline: #7A6D62`.
- **Dark Modes**: Off-white text (`#DAE2FD`, `#D9D5DC`, `#E5D5CA`) on deep surfaces to prevent halation.
- Priority never relies on color alone—badges pair color with an icon and text label (`HIGH`, `MED`, `LOW`).
- All form inputs have explicit `<label htmlFor="...">` elements and inline validation.

## Standardized Terminology
- **Today**: Primary task workspace.
- **Task**: An actionable item in Today.
- **Focus Session**: Active time-tracked work (`Focus: [Task Name] · X min elapsed` or Pomodoro countdown in `25/5` / `50/10` modes).
- **Back to Tasks**: Returns from Task Detail or 3D Orbit Mode to Today.

## Keyboard Shortcuts
| Shortcut | Action |
|---|---|
| `Ctrl + K` | Open/close **Command Palette** (tasks, navigation, actions) |
| `Ctrl + 1` | Switch to **Today** (Tasks) |
| `Ctrl + 2` | Switch to **Analytics** (when Beginner Mode is off) |
| `Ctrl + 3` | Switch to **Settings** |
| `Ctrl + N` | Expand Create Task and focus **Task Title** |
| `Ctrl + O` | Toggle 3D **Orbit Mode** |
| `Ctrl + Q` | Mark open task as a **Quick Win** (2-minute rule) |
| `Esc` | Close active modal/overlay or **Stop Focus Session** |
| `?` | Open/close **Keyboard Shortcuts & Help** modal |
