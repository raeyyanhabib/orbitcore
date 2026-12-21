import React, { useEffect, useRef } from 'react';

const SHORTCUTS = [
  { keys: 'Ctrl + 1', description: 'Go to Today (Tasks)' },
  { keys: 'Ctrl + 2', description: 'Go to Analytics' },
  { keys: 'Ctrl + 3', description: 'Go to Settings' },
  { keys: 'Ctrl + N', description: 'New Task (focus title input)' },
  { keys: 'Ctrl + O', description: 'Toggle 3D Orbit Mode' },
  { keys: 'Ctrl + Q', description: 'Quick Win (2-min rule in Task Detail)' },
  { keys: 'Esc', description: 'Close modal or Stop Focus Session' },
  { keys: '?', description: 'Open this Keyboard Shortcuts guide' },
];

export default function KeyboardHelpModal({ isOpen, onClose }) {
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-background/80 backdrop-blur-md p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="keyboard-help-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl p-6 shadow-2xl border border-outline-variant"
        style={{ background: 'var(--surface-container)', color: 'var(--on-surface)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary text-[22px]">keyboard</span>
            <h2 id="keyboard-help-title" className="text-lg font-bold text-on-surface">
              Keyboard Shortcuts & Help
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close help modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/40 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </div>

        <p className="text-sm text-on-surface-variant mb-4 leading-relaxed">
          OrbitCore is your single local task source. Use keyboard shortcuts to capture tasks and control Focus Sessions without leaving your workflow.
        </p>

        <ul className="divide-y divide-outline-variant/40">
          {SHORTCUTS.map((item) => (
            <li key={item.keys} className="py-2.5 flex items-center justify-between gap-4">
              <span className="text-sm text-on-surface">{item.description}</span>
              <kbd className="font-mono-num px-2 py-1 rounded-md text-xs font-semibold bg-surface text-primary border border-outline-variant shrink-0">
                {item.keys}
              </kbd>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary text-sm"
          >
            <span>Done</span>
            <kbd className="font-mono-num text-xs px-1.5 py-0.5 rounded bg-surface border border-outline-variant">Esc</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}
