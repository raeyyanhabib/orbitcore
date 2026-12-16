// src/renderer/components/FocusModeOverlay.jsx
// Renders the playful distraction alert modal when the user accesses non-approved apps in Focus Mode.

import React, { useState, useEffect } from "react";


export default function FocusModeOverlay({ activeTask, monitorUpdate, onDismiss, onPauseFocus, focusMessages }) {
  
  // 1. Curated fallback list of playful distraction reminders matching focusModemsgs.txt
  const fallbackTemplates = [
    "Psst! Still working on [TASK_NAME]?",
    "[APP_NAME]? Really? I thought you were focused 👀",
    "Hey, you've got [TASK_NAME] to do!",
    "The task is calling... 📞",
    "Plot twist: You were supposed to be doing [TASK_NAME]",
    "Quick check: Was [APP_NAME] on your approved list? 🤔",
    "[TASK_NAME] is waiting for you ⏰",
    "I see what you did there... [APP_NAME] instead of [TASK_NAME] 😏",
    "Task focus energy: ON | [APP_NAME] browsing: DETECTED",
    "Your task didn't distract itself! 👋",
    "POV: You meant to do [TASK_NAME]",
    "Error 404: Focus not found... let's get back to [TASK_NAME]! 💪",
    "[APP_NAME] is fun, but [TASK_NAME] completion is funner",
    "Is this the end of your [TASK_NAME] journey? Not yet!"
  ];

  const [activeMessage, setActiveMessage] = useState("");

  // 2. Select a random template and resolve placeholders [TASK_NAME] and [APP_NAME]
  useEffect(() => {
    if (!monitorUpdate) return;

    // Use custom focus messages from focusModemsgs.txt if loaded, otherwise fall back to templates
    const templatesToUse = focusMessages && focusMessages.length > 0 ? focusMessages : fallbackTemplates;
    
    // Choose a random index from the templates array
    const randomIndex = Math.floor(Math.random() * templatesToUse.length);
    const selectedTemplate = templatesToUse[randomIndex];

    const taskName = activeTask ? activeTask.title : "your task";
    const appName = monitorUpdate.appName || "another app";

    // Replace template parameters
    const formatted = selectedTemplate
      .replace("[TASK_NAME]", taskName)
      .replace("[APP_NAME]", appName);

    // Update active message state to render
    setActiveMessage(formatted);

  }, [monitorUpdate, focusMessages]);


  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onDismiss?.();
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onDismiss]);

  if (!monitorUpdate || monitorUpdate.isOnTask) {
    return null;
  }


  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="focus-detour-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 backdrop-blur-md p-4 animate-fade-in"
    >
      
      {/* Alert glassmorphic panel console */}
      <div className="w-full max-w-md glass-panel p-6 rounded-2xl shadow-2xl border border-error/40 text-center space-y-6">
        
        {/* Warning graphic indicator */}
        <div className="mx-auto w-14 h-14 rounded-full bg-error-container flex items-center justify-center text-on-error-container">
          <span className="material-symbols-outlined text-3xl">warning</span>
        </div>

        {/* Message container */}
        <div className="space-y-2">
          
          <h3 id="focus-detour-title" className="text-lg font-bold text-error font-space">
            Focus Detour Detected
          </h3>
          
          <p className="text-sm text-on-surface px-4 leading-relaxed">
            {`"${activeMessage}"`}
          </p>

        </div>

        {/* Informative details */}
        <div className="bg-surface rounded-xl p-3 border border-outline-variant text-xs text-left space-y-1.5 font-mono">
          <div className="flex justify-between gap-2">
            <span className="text-on-surface-variant">Focus Task:</span>
            <span className="text-primary font-semibold truncate">{activeTask?.title}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-on-surface-variant">Active Window:</span>
            <span className="text-error font-semibold truncate">{monitorUpdate.appName}</span>
          </div>
        </div>

        {/* Action button toggles */}
        <div className="flex flex-col space-y-2">
          
          <button 
            type="button"
            onClick={onDismiss}
            className="btn-focus w-full py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">center_focus_strong</span>
            Back to Focus (Esc)
          </button>
          
          <button 
            type="button"
            onClick={onPauseFocus}
            className="w-full py-2 text-on-surface-variant hover:text-on-surface text-xs font-semibold rounded-lg cursor-pointer"
          >
            Stop Focus Session
          </button>

        </div>

      </div>

    </div>
  );
}
