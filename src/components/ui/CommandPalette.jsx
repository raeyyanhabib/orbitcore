// src/components/ui/CommandPalette.jsx
// Lazy-loaded native <dialog> command palette (Ctrl+K / Cmd+K).
// Provides instant keyboard search across active tasks, views, themes, and desktop actions.

import React, { useState, useEffect, useMemo, useRef } from "react";
import Icon from "./Icon.jsx";

export default function CommandPalette({
  isOpen,
  onClose,
  taskList = [],
  isFocusActive = false,
  isBeginnerMode = false,
  onNavigate,
  onStartFocus,
  onStopFocus,
  onToggleTheme,
  onToggleOrbit,
  onNewTask,
  onOpenHelp,
  onBackupDb,
  onExportCsv,
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      setQuery("");
      setActiveIndex(0);
      dialog.showModal();
      setTimeout(() => inputRef.current?.focus(), 20);
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Fallback for click-outside dismissal where closedby is not supported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e) => { pressedOutside = outside(e); };
    const onUp = (e) => { if (pressedOutside && outside(e) && dialog.open) dialog.close(); };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const items = useMemo(() => {
    const actions = [
      { id: "new-task", group: "Actions", icon: "add_circle", label: "Create New Task", hint: "Ctrl+N", run: onNewTask },
      ...(isFocusActive
        ? [{ id: "stop-focus", group: "Actions", icon: "stop_circle", label: "Stop Active Focus Session", hint: "Esc", run: onStopFocus }]
        : []),
      { id: "nav-today", group: "Navigate", icon: "today", label: "Go to Today", hint: "Ctrl+1", run: () => onNavigate("tasks") },
      ...(!isBeginnerMode
        ? [{ id: "nav-analytics", group: "Navigate", icon: "insights", label: "Go to Analytics", hint: "Ctrl+2", run: () => onNavigate("analytics") }]
        : []),
      { id: "nav-settings", group: "Navigate", icon: "settings", label: "Go to Settings", hint: "Ctrl+3", run: () => onNavigate("settings") },
      { id: "nav-orbit", group: "Navigate", icon: "orbit", label: "Toggle 3D Orbit Mode", hint: "Ctrl+O", run: onToggleOrbit },
      { id: "toggle-theme", group: "Actions", icon: "palette", label: "Switch Light / Dark Mode", run: onToggleTheme },
      { id: "backup-db", group: "Data", icon: "database", label: "Backup SQLite Database", run: onBackupDb },
      { id: "export-csv", group: "Data", icon: "download", label: "Export Focus Logs (CSV)", run: onExportCsv },
      { id: "open-help", group: "Help", icon: "keyboard", label: "Open Keyboard Shortcuts", hint: "?", run: onOpenHelp },
    ];

    const taskItems = taskList
      .filter((t) => !t.is_completed)
      .slice(0, 40)
      .map((t) => ({
        id: `focus-task-${t.id}`,
        group: "Focus Task",
        icon: "rocket_launch",
        label: t.title,
        hint: t.priority,
        run: () => onStartFocus(t),
      }));

    const all = [...actions, ...taskItems];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 14);
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [
    query,
    taskList,
    isFocusActive,
    isBeginnerMode,
    onNavigate,
    onStartFocus,
    onStopFocus,
    onToggleTheme,
    onToggleOrbit,
    onNewTask,
    onOpenHelp,
    onBackupDb,
    onExportCsv,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const executeItem = (item) => {
    if (!item) return;
    dialogRef.current?.close();
    item.run?.();
  };

  const handleKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter" && items[activeIndex]) {
      e.preventDefault();
      executeItem(items[activeIndex]);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="command-palette-title"
      className="orbit-dialog w-full max-w-xl"
      onClose={() => onClose?.()}
    >
      <div className="surface-glass rounded-2xl overflow-hidden border border-outline-variant shadow-2xl">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-outline-variant/50">
          <Icon name="search" size={18} className="text-primary" />
          <h1 id="command-palette-title" className="sr-only">Command Palette</h1>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search tasks, navigate, or run a command..."
            aria-label="Search commands and tasks"
            className="flex-1 bg-transparent text-base text-on-surface placeholder:text-on-surface-variant/80 min-h-[40px]"
          />
          <kbd className="font-mono-num text-xs px-1.5 py-0.5 rounded bg-surface border border-outline-variant text-on-surface-variant shrink-0">
            Esc
          </kbd>
        </div>

        <div className="max-h-[360px] overflow-y-auto custom-scrollbar p-2">
          {items.length === 0 ? (
            <p className="text-sm text-on-surface-variant text-center py-8">
              No matching commands or tasks.
            </p>
          ) : (
            <ul role="listbox" aria-label="Commands and tasks" className="space-y-0.5">
              {items.map((item, idx) => {
                const selected = idx === activeIndex;
                return (
                  <li key={item.id} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => executeItem(item)}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        selected
                          ? "bg-primary-container text-on-primary-container"
                          : "text-on-surface hover:bg-surface-container-high"
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon
                          name={item.icon}
                          size={17}
                          className={selected ? "text-on-primary-container" : "text-primary"}
                        />
                        <span className="text-sm font-medium truncate">{item.label}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className={`text-xs ${selected ? "text-on-primary-container/80" : "text-on-surface-variant"}`}>
                          {item.group}
                        </span>
                        {item.hint && (
                          <kbd className="font-mono-num text-[11px] px-1.5 py-0.5 rounded bg-surface/80 text-on-surface-variant border border-outline-variant/60">
                            {item.hint}
                          </kbd>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  );
}
