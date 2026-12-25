// src/components/ui/VirtualTaskList.jsx
// Zero-dependency virtualized task list for 60 FPS scrolling & <10ms filter updates.
// Lists <= 20 items render directly with staggered compositor-only entry animations;
// lists > 20 items render only the visible window positioned via GPU translateY().

import React, { useState, useRef, useEffect, useCallback } from 'react';
import TaskRow from './TaskRow.jsx';

const VIRTUAL_THRESHOLD = 20;

export default function VirtualTaskList({
  tasks,
  activeTaskId,
  selectedTaskIds,
  rowHeight = 82,
  overscan = 5,
  maxHeight = 460,
  onOpenDetails,
  onContextMenu,
  onToggleSelect,
  onComplete,
  onStartFocus,
  onStopFocus,
  footer = null,
}) {
  const containerRef = useRef(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(maxHeight);

  const shouldVirtualize = tasks.length > VIRTUAL_THRESHOLD;

  useEffect(() => {
    if (!shouldVirtualize || !containerRef.current) return;
    const el = containerRef.current;
    setViewportHeight(el.clientHeight || maxHeight);

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect?.height;
      if (h > 0) setViewportHeight(h);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [shouldVirtualize, maxHeight]);

  // Reset scrollTop if filtered list shrinks below current scroll offset
  useEffect(() => {
    if (shouldVirtualize && containerRef.current) {
      const maxScroll = Math.max(0, tasks.length * rowHeight - viewportHeight);
      if (scrollTop > maxScroll) {
        containerRef.current.scrollTop = maxScroll;
        setScrollTop(maxScroll);
      }
    }
  }, [tasks.length, rowHeight, viewportHeight, scrollTop, shouldVirtualize]);

  const handleScroll = useCallback((e) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  if (!shouldVirtualize) {
    return (
      <div
        className="flex-1 overflow-y-auto custom-scrollbar pr-0.5"
        style={{ maxHeight }}
      >
        <div className="flex flex-col gap-2">
          {tasks.map((task) => (
            <div key={task.id} className="task-row-enter">
              <TaskRow
                task={task}
                isActive={Boolean(activeTaskId && activeTaskId === task.id)}
                isSelected={selectedTaskIds.has(task.id)}
                onOpenDetails={onOpenDetails}
                onContextMenu={onContextMenu}
                onToggleSelect={onToggleSelect}
                onComplete={onComplete}
                onStartFocus={onStartFocus}
                onStopFocus={onStopFocus}
              />
            </div>
          ))}
          {footer}
        </div>
      </div>
    );
  }

  const totalHeight = tasks.length * rowHeight;
  const startIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const visibleCount = Math.ceil(viewportHeight / rowHeight) + overscan * 2;
  const endIndex = Math.min(tasks.length - 1, startIndex + visibleCount);

  const visibleItems = [];
  for (let i = startIndex; i <= endIndex; i++) {
    const task = tasks[i];
    visibleItems.push(
      <div
        key={task.id}
        data-virtual-row="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          transform: `translateY(${i * rowHeight}px)`,
        }}
      >
        <TaskRow
          task={task}
          isActive={Boolean(activeTaskId && activeTaskId === task.id)}
          isSelected={selectedTaskIds.has(task.id)}
          onOpenDetails={onOpenDetails}
          onContextMenu={onContextMenu}
          onToggleSelect={onToggleSelect}
          onComplete={onComplete}
          onStartFocus={onStartFocus}
          onStopFocus={onStopFocus}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="flex-1 overflow-y-auto custom-scrollbar pr-0.5"
      style={{ maxHeight, contain: 'strict' }}
    >
      <div
        style={{
          position: 'relative',
          height: totalHeight,
          width: '100%',
        }}
      >
        {visibleItems}
      </div>
      {footer && <div className="mt-2">{footer}</div>}
    </div>
  );
}
