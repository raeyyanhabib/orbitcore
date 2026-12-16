// src/renderer/components/FocusStatusBar.jsx
// Isolates elapsed focus timer, activity tracking (useRef), and auto-stop checks
// so App.jsx never re-renders on mousemove, keydown, or timer ticks.

import React, { useState, useEffect, useRef } from "react";

export default function FocusStatusBar({
  isFocusActive,
  activeTask,
  autoStopMinutes,
  themeMode,
  onStopFocus,
  onOpenMobileMenu,
  triggerToast,
}) {
  const [elapsedMinutes, setElapsedMinutes] = useState(0);
  const startedAtRef = useRef(null);
  const lastActivityRef = useRef(Date.now());
  const lastBumpRef = useRef(0);
  const stoppingRef = useRef(false);

  // Throttled activity tracker in ref (0 React re-renders)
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

  // 15s display timer + 30s idle / auto-stop guard (side effects outside setState)
  useEffect(() => {
    if (!isFocusActive) {
      startedAtRef.current = null;
      stoppingRef.current = false;
      setElapsedMinutes(0);
      return;
    }

    startedAtRef.current = Date.now();
    stoppingRef.current = false;
    setElapsedMinutes(0);

    const tickTimer = setInterval(() => {
      if (!startedAtRef.current) return;
      const mins = Math.floor((Date.now() - startedAtRef.current) / 60000);
      setElapsedMinutes((prev) => (prev === mins ? prev : mins));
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
  }, [isFocusActive, autoStopMinutes, onStopFocus, triggerToast]);

  return (
    <header
      className="sticky top-0 z-30 px-5 sm:px-8 py-3 border-b border-outline-variant/40 backdrop-blur-md flex items-center justify-between gap-3"
      style={{
        background:
          themeMode === "light"
            ? "rgba(248, 250, 252, 0.9)"
            : "rgba(11, 13, 23, 0.85)",
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden text-on-surface-variant hover:text-primary p-2 bg-surface-container rounded-xl flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">menu</span>
        </button>

        {isFocusActive ? (
          <div className="flex items-center gap-2.5 min-w-0" role="status" aria-live="polite">
            <span className="w-2.5 h-2.5 rounded-full bg-tertiary shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-on-surface truncate">
              Focus: {activeTask?.title || "Active Session"} · {elapsedMinutes} min elapsed
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs sm:text-sm text-on-surface-variant font-medium">
            <span className="w-2 h-2 rounded-full bg-outline shrink-0" />
            <span>Ready to focus</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isFocusActive && (
          <button
            type="button"
            onClick={() => onStopFocus()}
            className="px-3 py-1.5 rounded-lg bg-error-container text-on-error-container text-xs font-bold flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">stop_circle</span>
            Stop Focus (Esc)
          </button>
        )}
      </div>
    </header>
  );
}
