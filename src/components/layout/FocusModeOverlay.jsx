// src/components/layout/FocusModeOverlay.jsx
// Native <dialog> distraction alert displayed when the active window leaves the task's
// approved app list during a Focus Session. Uses showModal() for native focus trapping & Esc.

import React, { useState, useEffect, useRef } from "react";
import Icon from "../ui/Icon.jsx";

const FALLBACK_TEMPLATES = [
  "Psst! Still working on [TASK_NAME]?",
  "[APP_NAME]? Really? Check back in on your goal.",
  "Hey, you've got [TASK_NAME] to finish!",
  "The task is calling.",
  "Plot twist: You were supposed to be doing [TASK_NAME].",
  "Quick check: Was [APP_NAME] on your approved list?",
  "[TASK_NAME] is waiting for you.",
  "Error 404: Focus not found — let's get back to [TASK_NAME]!",
];

export default function FocusModeOverlay({ activeTask, monitorUpdate, onDismiss, onPauseFocus, focusMessages }) {
  const [activeMessage, setActiveMessage] = useState("");
  const dialogRef = useRef(null);
  const shouldShow = Boolean(monitorUpdate && !monitorUpdate.isOnTask);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (shouldShow && !dialog.open) {
      dialog.showModal();
    } else if (!shouldShow && dialog.open) {
      dialog.close();
    }
  }, [shouldShow]);

  useEffect(() => {
    if (!shouldShow) return;
    const templates = focusMessages && focusMessages.length > 0 ? focusMessages : FALLBACK_TEMPLATES;
    const selected = templates[Math.floor(Math.random() * templates.length)];
    const taskName = activeTask ? activeTask.title : "your task";
    const appName = monitorUpdate.appName || "another app";
    setActiveMessage(selected.replace("[TASK_NAME]", taskName).replace("[APP_NAME]", appName));
  }, [shouldShow, monitorUpdate, focusMessages, activeTask]);

  return (
    <dialog
      ref={dialogRef}
      closedby="closerequest"
      aria-labelledby="focus-detour-title"
      className="orbit-dialog w-full max-w-md"
      onClose={() => onDismiss?.()}
    >
      <div className="w-full glass-panel p-6 rounded-2xl border border-error/40 text-center space-y-6">
        <div className="mx-auto w-14 h-14 rounded-full bg-error-container flex items-center justify-center text-on-error-container">
          <Icon name="warning" size={28} />
        </div>

        <div className="space-y-2">
          <h1 id="focus-detour-title" className="text-lg font-bold text-error font-space">
            Focus Detour Detected
          </h1>
          <p className="text-sm text-on-surface px-4 leading-relaxed">
            {`"${activeMessage}"`}
          </p>
        </div>

        <div className="bg-surface rounded-xl p-3 border border-outline-variant text-xs text-left space-y-1.5 font-mono-num">
          <div className="flex justify-between gap-2">
            <span className="text-on-surface-variant">Focus Task:</span>
            <span className="text-primary font-semibold truncate">{activeTask?.title}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-on-surface-variant">Active Window:</span>
            <span className="text-error font-semibold truncate">{monitorUpdate?.appName}</span>
          </div>
        </div>

        <div className="flex flex-col space-y-2">
          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            className="btn-focus w-full py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Icon name="center_focus_strong" size={18} />
            <span>Back to Focus</span>
            <kbd className="font-mono-num text-xs px-1.5 py-0.5 rounded bg-background/20">Esc</kbd>
          </button>

          <button
            type="button"
            onClick={onPauseFocus}
            className="min-h-[44px] w-full py-2 text-on-surface-variant hover:text-on-surface text-xs font-semibold rounded-lg cursor-pointer"
          >
            Stop Focus Session
          </button>
        </div>
      </div>
    </dialog>
  );
}
