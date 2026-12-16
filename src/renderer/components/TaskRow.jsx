import React from 'react';
import { PRIORITY_BADGE } from '../constants/priority';

function renderDeadlineBadge(deadlineStr) {
  if (!deadlineStr) return null;
  try {
    const dl = new Date(deadlineStr);
    const diffMs = dl - new Date();
    const diffHours = Math.round(diffMs / (1000 * 60 * 60));
    if (diffMs < 0) {
      return <span className="text-[10px] bg-error/20 text-error px-2 py-0.5 rounded font-bold uppercase">Overdue!</span>;
    }
    if (diffHours < 24) {
      return <span className="text-[10px] bg-secondary/20 text-secondary px-2 py-0.5 rounded font-bold uppercase">Due in {diffHours}h</span>;
    }
    const diffDays = Math.round(diffHours / 24);
    return <span className="text-[10px] bg-tertiary/20 text-tertiary px-2 py-0.5 rounded font-bold uppercase">Due in {diffDays}d</span>;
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
      <span key={idx} className="text-[9px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-mono">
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

  return (
    <div
      onClick={() => onOpenDetails(task)}
      onContextMenu={(e) => onContextMenu(e, task)}
      className={`group cursor-pointer active:scale-[0.995] transition-colors rounded-xl px-3 py-2.5 flex items-center justify-between border ${
        isActive
          ? "border-primary"
          : isSelected
          ? "border-primary/50 bg-primary/5"
          : "border-outline/10 hover:border-outline/30 hover:bg-surface-variant/20"
      }`}
      style={{
        background: isActive
          ? "var(--primary-container)"
          : isSelected
          ? "var(--surface-container-high)"
          : "var(--surface)",
      }}
    >
      <div className="flex items-center gap-2.5 flex-1 min-w-0 pr-2">
        <div
          onClick={(e) => onToggleSelect(task.id, e)}
          className="p-1 rounded hover:bg-surface-variant/50 transition-colors text-on-surface-variant flex items-center justify-center cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">
            {isSelected ? "check_box" : "check_box_outline_blank"}
          </span>
        </div>

        <div
          className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${badge.bg}`}
          title={badge.tooltip}
        >
          <span className="material-symbols-outlined text-[12px]">{badge.icon}</span>
          <span>{badge.label}</span>
        </div>

        <div className="flex flex-col min-w-0 flex-1 ml-1">
          <span className={`text-xs font-semibold truncate ${isActive ? "text-primary font-bold" : "text-on-surface"}`}>
            {task.title}
          </span>
          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
            <span className="text-[9px] text-on-surface-variant uppercase tracking-wider">{task.type}</span>
            {renderDeadlineBadge(task.deadline)}
            {renderTags(task.tags)}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => onComplete(task.id)}
          title="Complete Task"
          aria-label={`Complete ${task.title}`}
          className="bg-tertiary-container text-on-tertiary-container hover:bg-tertiary hover:text-on-tertiary p-2 rounded-lg transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
        >
          <span className="material-symbols-outlined text-[16px]">check</span>
        </button>
        {isActive ? (
          <button
            type="button"
            onClick={onStopFocus}
            title="Stop Focus"
            aria-label={`Stop focus on ${task.title}`}
            className="bg-error-container text-on-error-container px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer min-h-[36px]"
          >
            <span className="material-symbols-outlined text-[16px]">stop</span>
            <span className="hidden sm:inline">Stop</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onStartFocus(task.id)}
            title="Begin Focus"
            aria-label={`Begin focus on ${task.title}`}
            className="btn-focus px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer min-h-[36px]"
          >
            <span className="material-symbols-outlined text-[16px]">rocket_launch</span>
            <span className="hidden sm:inline">Focus</span>
          </button>
        )}
      </div>
    </div>
  );
});

export default TaskRow;
