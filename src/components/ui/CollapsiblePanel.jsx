import React, { useState } from 'react';

export default function CollapsiblePanel({ title, icon, children, defaultOpen = true, badge = null, forceOpen = false, onOpen = null }) {
  const storageKey = `orbit_panel_${title.toLowerCase().replace(/\s+/g, '_')}`;
  
  const [isOpen, setIsOpen] = useState(() => {
    const saved = localStorage.getItem(storageKey);
    return saved !== null ? JSON.parse(saved) : defaultOpen;
  });

  React.useEffect(() => {
    if (isOpen && onOpen) {
      onOpen();
    }
  }, [isOpen, onOpen]);

  React.useEffect(() => {
    if (forceOpen && !isOpen) {
      setIsOpen(true);
      localStorage.setItem(storageKey, JSON.stringify(true));
    }
  }, [forceOpen, isOpen, storageKey]);

  const toggleOpen = () => {
    setIsOpen((prev) => {
      const next = !prev;
      localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  };

  return (
    <div className="overflow-hidden mb-5 rounded-2xl bg-surface-container text-on-surface border border-outline-variant/40">
      {/* Panel Header */}
      <button
        onClick={toggleOpen}
        type="button"
        aria-expanded={isOpen}
        className="w-full min-h-[48px] px-5 py-3 flex items-center justify-between transition-colors cursor-pointer select-none"
        style={{
          background: isOpen ? "var(--surface-container-high)" : "transparent",
        }}
      >
        <div className="flex items-center gap-2.5">
          {icon && (
            <span
              className="material-symbols-outlined text-[18px] text-primary"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              {icon}
            </span>
          )}
          <h2 className="font-bold text-base text-on-surface" style={{ letterSpacing: "-0.025em" }}>
            {title}
          </h2>
          {badge !== null && badge !== undefined && (
            <span className="font-mono-num px-2 py-0.5 text-xs font-semibold rounded-full bg-primary-container text-on-primary-container">
              {badge}
            </span>
          )}
        </div>

        <span
          className={`material-symbols-outlined text-[18px] transition-transform duration-200 text-on-surface-variant ${isOpen ? 'rotate-180' : 'rotate-0'}`}
          aria-hidden="true"
        >
          expand_more
        </span>
      </button>

      {/* Panel Body */}
      {isOpen && (
        <div className="p-5">
          {children}
        </div>
      )}
    </div>
  );
}
