import React, { useState, useRef, useEffect } from 'react';
import { PRIORITY_BADGE } from '../../data/priority';

function renderDeadlineBadge(deadlineStr) {
  if (!deadlineStr) return null;
  try {
    const dl = new Date(deadlineStr);
    const diffMs = dl - new Date();
    const diffHours = Math.round(diffMs / (1000 * 60 * 60));
    if (diffMs < 0) {
      return <span className="text-xs bg-error/20 text-error px-2 py-0.5 rounded font-semibold">Overdue</span>;
    }
    if (diffHours < 24) {
      return <span className="font-mono-num text-xs bg-secondary/20 text-secondary px-2 py-0.5 rounded font-semibold">Due in {diffHours}h</span>;
    }
    const diffDays = Math.round(diffHours / 24);
    return <span className="font-mono-num text-xs bg-tertiary/20 text-tertiary px-2 py-0.5 rounded font-semibold">Due in {diffDays}d</span>;
  } catch {
    return null;
  }
}

function renderTags(tagsStr) {
  if (!tagsStr) return null;
  try {
    const arr = JSON.parse(tagsStr);
    if (!Array.isArray(arr) || arr.length === 0) return null;
    return arr.map((tag, idx) => (
      <span key={idx} className="font-mono-num text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded">
        #{tag}
      </span>
    ));
  } catch {
    return null;
  }
}

const TaskRow = React.memo(function TaskRow({
  task,
  isActive,
  isSelected,
  onOpenDetails,
  onContextMenu,
  onToggleSelect,
  onComplete,
  onStartFocus,
  onStopFocus,
}) {
  const badge = PRIORITY_BADGE[task.priority] || PRIORITY_BADGE.Medium;
  const [completing, setCompleting] = useState(false);
  const completeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
    };
  }, []);

  const handleCompleteClick = () => {
    if (completing) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) {
      onComplete(task.id);
      return;
    }
    setCompleting(true);
    completeTimerRef.current = setTimeout(() => {
      onComplete(task.id);
    }, 180);
  };

  return (
    <div
      onClick={() => onOpenDetails(task)}
      onContextMenu={(e) => onContextMenu(e, task)}
      className={`group cursor-pointer active:scale-[0.995] transition-colors rounded-xl px-2.5 py-2 flex items-center justify-between border ${
        completing ? 'task-row-completing' : ''
      } ${
        isActive
          ? "border-primary ring-1 ring-primary/40"
          : isSelected
          ? "border-primary/50 bg-primary/5"
          : "border-outline-variant/50 hover:border-outline/60 hover:bg-surface-variant/20"
      }`}
      style={{
        background: isActive || isSelected
          ? "var(--surface-container-high)"
          : "var(--surface)",
      }}
    >
      <div className="flex items-center gap-2 flex-1 min-w-0 pr-2">
        <button
          type="button"
          onClick={(e) => onToggleSelect(task.id, e)}
          aria-pressed={isSelected}
          aria-label={`Select ${task.title}`}
          className="min-h-[44px] min-w-[44px] rounded-lg hover:bg-surface-variant/50 transition-colors text-on-surface-variant flex items-center justify-center cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {isSelected ? "check_box" : "check_box_outline_blank"}
          </span>
        </button>

        <div
          className={`flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium shrink-0 ${badge.bg}`}
          title={badge.tooltip}
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">{badge.icon}</span>
          <span>{badge.label}</span>
        </div>

        <div className="flex flex-col min-w-0 flex-1 ml-1">
          <span className={`text-sm font-semibold truncate ${isActive ? "text-primary font-bold" : "text-on-surface"}`}>
            {task.title}
          </span>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <span className="label-meta">{task.type}</span>
            {renderDeadlineBadge(task.deadline)}
            {renderTags(task.tags)}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={handleCompleteClick}
          disabled={completing}
          title="Complete Task"
          aria-label={`Complete ${task.title}`}
          className="bg-surface-container-high text-on-surface hover:bg-tertiary-container hover:text-on-tertiary-container border border-outline-variant/60 rounded-lg transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check</span>
        </button>
        {isActive ? (
          <button
            type="button"
            onClick={onStopFocus}
            title="Stop Focus"
            aria-label={`Stop focus on ${task.title}`}
            className="bg-error-container text-on-error-container px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 cursor-pointer min-h-[44px] min-w-[44px]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">stop</span>
            <span className="hidden sm:inline">Stop</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onStartFocus(task.id)}
            title="Begin Focus"
            aria-label={`Begin focus on ${task.title}`}
            className="btn-focus px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 cursor-pointer min-h-[44px] min-w-[44px]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">rocket_launch</span>
            <span className="hidden sm:inline">Focus</span>
          </button>
        )}
      </div>
    </div>
  );
});

export default TaskRow;
