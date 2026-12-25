// src/components/ui/AppSelectionModal.jsx
// Native <dialog> modal letting the user approve target apps before starting a Focus Session.

import React, { useState, useEffect, useRef } from 'react';
import Icon from './Icon.jsx';

export default function AppSelectionModal({ onConfirm, onCancel, taskId }) {
  const [runningApps, setRunningApps] = useState([]);
  const [selectedApps, setSelectedApps] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState("whitelist");
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog && dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    window.electronAPI.sendTaskAction("getRunningApps", { taskId });

    window.electronAPI.onReceiveFromMain("running-apps", (apps) => {
      setRunningApps(apps);
      setLoading(false);
    });
  }, [taskId]);

  const handleToggleApp = (appName) => {
    setSelectedApps((prev) => {
      const next = new Set(prev);
      if (next.has(appName)) next.delete(appName);
      else next.add(appName);
      return next;
    });
  };

  const handleConfirm = () => {
    onConfirm({
      filterMode,
      allowedApps: Array.from(selectedApps),
    });
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="app-selection-title"
      className="orbit-dialog w-full max-w-2xl"
      onClose={() => onCancel?.()}
    >
      <div className="surface-glass rounded-3xl p-8 max-h-[85vh] overflow-y-auto custom-scrollbar">
        <h1 id="app-selection-title" className="text-2xl font-bold text-on-surface mb-2 flex items-center gap-2.5">
          <Icon name="security" size={24} className="text-primary" />
          Focus App Filter
        </h1>
        <p className="text-on-surface-variant text-sm mb-6">
          Define which apps count as on-task during this focus session.
        </p>

        <div className="flex flex-wrap gap-2 mb-6 bg-surface rounded-lg p-1 w-fit border border-outline-variant/40">
          <button
            type="button"
            onClick={() => { setFilterMode("whitelist"); setSelectedApps(new Set()); }}
            className={`min-h-[44px] px-4 py-2 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
              filterMode === "whitelist"
                ? "bg-primary text-on-primary"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            Whitelist (Only these count)
          </button>
          <button
            type="button"
            onClick={() => { setFilterMode("blacklist"); setSelectedApps(new Set()); }}
            className={`min-h-[44px] px-4 py-2 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
              filterMode === "blacklist"
                ? "bg-primary text-on-primary"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            Blacklist (Block these)
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-on-surface-variant gap-2">
            <Icon name="sync" size={18} className="animate-spin" />
            <span className="text-sm">Scanning running processes...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 max-h-96 overflow-y-auto custom-scrollbar pr-1">
            {runningApps.map((app) => (
              <label
                key={app.name}
                className="flex items-center gap-3 min-h-[48px] p-3 bg-surface rounded-xl border border-outline-variant/40 cursor-pointer hover:bg-surface-variant/40 transition-colors"
              >
                <input
                  type="checkbox"
                  checked={selectedApps.has(app.name)}
                  onChange={() => handleToggleApp(app.name)}
                  className="w-4 h-4 cursor-pointer accent-primary shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-on-surface truncate">
                    {app.displayName || app.name}
                  </p>
                  <p className="text-xs text-on-surface-variant truncate font-mono-num">
                    {app.name}
                  </p>
                </div>
              </label>
            ))}
          </div>
        )}

        <div className="flex gap-3 justify-end">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={selectedApps.size === 0}
            className="btn-focus px-6 py-2.5 rounded-xl font-semibold cursor-pointer flex items-center gap-2"
          >
            <Icon name="check" size={18} />
            Confirm &amp; Start Focus
          </button>
        </div>
      </div>
    </dialog>
  );
}
