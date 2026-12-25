// src/components/ui/KeyboardHelpModal.jsx
// Native <dialog> keyboard reference modal. Using showModal() grants built-in focus
// containment, top-layer rendering, background inertness, Esc dismissal, and focus return.

import React, { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';

const SHORTCUTS = [
  { keys: 'Ctrl + K', description: 'Open Command Palette (search tasks & actions)' },
  { keys: 'Ctrl + 1', description: 'Go to Today (Tasks)' },
  { keys: 'Ctrl + 2', description: 'Go to Analytics' },
  { keys: 'Ctrl + 3', description: 'Go to Settings' },
  { keys: 'Ctrl + N', description: 'New Task (focus quick-capture input)' },
  { keys: 'Ctrl + O', description: 'Toggle 3D Orbit Mode' },
  { keys: 'Ctrl + Q', description: 'Quick Win (2-min rule in Task Detail)' },
  { keys: 'Esc', description: 'Close modal or Stop Focus Session' },
  { keys: '?', description: 'Open this Keyboard Shortcuts guide' },
];

export default function KeyboardHelpModal({ isOpen, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Progressive enhancement fallback for click-outside dismissal where closedby is absent
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e) => { pressedOutside = outside(e); };
    const onUp = (e) => { if (pressedOutside && outside(e) && dialog.open) dialog.close(); };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="keyboard-help-title"
      className="orbit-dialog w-full max-w-md"
      onClose={() => onClose?.()}
    >
      <div
        className="w-full rounded-2xl p-6 shadow-2xl border border-outline-variant surface-glass"
        style={{ color: 'var(--on-surface)' }}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <Icon name="keyboard" size={22} className="text-primary" />
            <h1 id="keyboard-help-title" className="text-lg font-bold text-on-surface">
              Keyboard Shortcuts &amp; Help
            </h1>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close help modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/40 cursor-pointer"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <p className="text-sm text-on-surface-variant mb-4 leading-relaxed">
          OrbitCore is your single local task source. Use keyboard shortcuts to capture tasks, launch commands, and control Focus Sessions without leaving your workflow.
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
            autoFocus
            onClick={() => dialogRef.current?.close()}
            className="btn-secondary text-sm"
          >
            <span>Done</span>
            <kbd className="font-mono-num text-xs px-1.5 py-0.5 rounded bg-surface border border-outline-variant">Esc</kbd>
          </button>
        </div>
      </div>
    </dialog>
  );
}
