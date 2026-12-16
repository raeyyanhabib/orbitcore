# OrbitCore Design System, Accessibility & Shortcuts

## Token Architecture
- **`src/renderer/styles/tokens.css`**: Base palette, semantic status tokens (`--status-success`, `--status-error`, `--status-warning`, `--status-info`), focus ring tokens (`--focus-ring`, `--focus-ring-width`), and motion tokens (`--motion-fast: 120ms`, `--motion-base: 220ms`, `--motion-toast: 280ms`).
- **`src/renderer/styles/accessibility.css`**: `overflow-x: clip`, `:focus-visible` outlines, `.btn-focus`, `.reminder-toast`, `.success-checkmark`, and `@media (prefers-reduced-motion: reduce)` fallbacks.
- **`src/renderer/constants/priority.js`**: Shared Three.js hex colors (`PRIORITY_HEX`) and accessible icon+label badges (`PRIORITY_BADGE`).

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
- **Focus Session**: Active time-tracked work (`Focus: [Task Name] · X min elapsed`).
- **Back to Tasks**: Returns from Task Detail or 3D Orbit Mode to Today.

## Keyboard Shortcuts
| Shortcut | Action |
|---|---|
| `Ctrl + 1` | Switch to **Today** (Tasks) |
| `Ctrl + 2` | Switch to **Analytics** (when Beginner Mode is off) |
| `Ctrl + 3` | Switch to **Settings** |
| `Ctrl + N` | Expand Create Task and focus **Task Title** |
| `Ctrl + O` | Toggle 3D **Orbit Mode** |
| `Ctrl + Q` | Mark open task as a **Quick Win** (2-minute rule) |
| `Esc` | Close active modal/overlay or **Stop Focus Session** |
| `?` | Open/close **Keyboard Shortcuts & Help** modal |
