// src/components/layout/FocusStatusBar.jsx
// Isolates elapsed focus timer, optional Pomodoro/interval countdown, activity tracking (useRef),
// and auto-stop checks so App.jsx never re-renders on mousemove, keydown, or timer ticks.

import React, { useState, useEffect, useRef } from "react";
import Icon from "../ui/Icon.jsx";

const INTERVAL_PRESETS = {
  "25/5": { workMin: 25, breakMin: 5 },
  "50/10": { workMin: 50, breakMin: 10 },
};

export default function FocusStatusBar({
  isFocusActive,
  activeTask,
  autoStopMinutes,
  focusIntervalMode = "free",
  onStopFocus,
  onOpenMobileMenu,
  onOpenCommandPalette,
  triggerToast,
}) {
  const [elapsedMinutes, setElapsedMinutes] = useState(0);
  const startedAtRef = useRef(null);
  const lastActivityRef = useRef(Date.now());
  const lastBumpRef = useRef(0);
  const stoppingRef = useRef(false);
  const blockNotifiedRef = useRef(false);

  const preset = INTERVAL_PRESETS[focusIntervalMode] || null;

  // Throttled activity tracker in ref (0 React re-renders on pointer/key bursts)
  useEffect(() => {
    if (!isFocusActive) return;
    lastActivityRef.current = Date.now();

    const bumpActivity = () => {
      const now = Date.now();
      if (now - lastBumpRef.current >= 5000) {
        lastBumpRef.current = now;
        lastActivityRef.current = now;
      }
    };

    window.addEventListener("mousemove", bumpActivity, { passive: true });
    window.addEventListener("keydown", bumpActivity, { passive: true });
    return () => {
      window.removeEventListener("mousemove", bumpActivity);
      window.removeEventListener("keydown", bumpActivity);
    };
  }, [isFocusActive]);

  // 15s display timer + Pomodoro block nudge + 30s idle / auto-stop guard
  useEffect(() => {
    if (!isFocusActive) {
      startedAtRef.current = null;
      stoppingRef.current = false;
      blockNotifiedRef.current = false;
      setElapsedMinutes(0);
      return;
    }

    startedAtRef.current = Date.now();
    stoppingRef.current = false;
    blockNotifiedRef.current = false;
    setElapsedMinutes(0);

    const tickTimer = setInterval(() => {
      if (!startedAtRef.current) return;
      const mins = Math.floor((Date.now() - startedAtRef.current) / 60000);
      setElapsedMinutes((prev) => (prev === mins ? prev : mins));

      // Fire one gentle break nudge when the configured work block completes
      if (preset && !blockNotifiedRef.current && mins >= preset.workMin) {
        blockNotifiedRef.current = true;
        triggerToast?.(
          "success",
          `${preset.workMin}-min focus block complete! Take a ${preset.breakMin}-min break.`
        );
      }
    }, 15000);

    const guardTimer = setInterval(() => {
      if (stoppingRef.current || !startedAtRef.current) return;

      const maxMins = parseInt(autoStopMinutes || "120", 10);
      const elapsedMs = Date.now() - startedAtRef.current;
      if (maxMins > 0 && elapsedMs >= maxMins * 60000) {
        stoppingRef.current = true;
        onStopFocus(`Auto-paused after ${maxMins} min. Ready when you are.`);
        return;
      }

      const idleMs = Date.now() - lastActivityRef.current;
      if (idleMs >= 30 * 60000) {
        stoppingRef.current = true;
        onStopFocus("Focus paused after 30 min of inactivity.");
      }
    }, 30000);

    return () => {
      clearInterval(tickTimer);
      clearInterval(guardTimer);
    };
  }, [isFocusActive, autoStopMinutes, preset, onStopFocus, triggerToast]);

  const remainingMin = preset ? Math.max(0, preset.workMin - elapsedMinutes) : null;

  return (
    <header
      className="sticky top-0 z-30 px-5 sm:px-8 py-3 border-b border-outline-variant/40 bg-background/90 backdrop-blur-md flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden text-on-surface-variant hover:text-primary min-h-[44px] min-w-[44px] p-2 bg-surface-container rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
        >
          <Icon name="menu" size={18} />
        </button>

        {isFocusActive ? (
          <div
            className="inline-flex items-center gap-2.5 min-w-0 px-3 py-1.5 rounded-full border border-primary/40 bg-primary-container/25"
            role="status"
            aria-live="polite"
          >
            <span className="w-2 h-2 rounded-full bg-primary shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-on-surface truncate">
              Focus: {activeTask?.title || "Active Session"}
            </span>
            <span className="text-on-surface-variant shrink-0" aria-hidden="true">·</span>
            <span className="font-mono-num text-xs font-medium text-primary shrink-0">
              {elapsedMinutes} min elapsed
              {remainingMin !== null && remainingMin > 0 ? ` · ${remainingMin}m left` : ""}
            </span>
          </div>
        ) : (
          <div className="flex items-center text-sm text-on-surface-variant font-medium">
            <span>Ready to focus</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open command palette"
            className="min-h-[44px] px-3 py-2 rounded-xl bg-surface-container border border-outline-variant/50 hover:border-primary/60 text-on-surface-variant hover:text-on-surface text-xs font-medium hidden sm:flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Icon name="search" size={15} />
            <span>Commands</span>
            <kbd className="font-mono-num text-[11px] px-1.5 py-0.5 rounded bg-surface border border-outline-variant">
              Ctrl+K
            </kbd>
          </button>
        )}

        {isFocusActive && (
          <button
            type="button"
            onClick={() => onStopFocus()}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-error-container text-on-error-container text-xs font-semibold flex items-center gap-2 hover:opacity-90 cursor-pointer"
          >
            <Icon name="stop_circle" size={16} />
            <span>Stop Focus</span>
            <kbd className="font-mono-num text-[11px] px-1.5 py-0.5 rounded bg-background/20">Esc</kbd>
          </button>
        )}
      </div>
    </header>
  );
}
