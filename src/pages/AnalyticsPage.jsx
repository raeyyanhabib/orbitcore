import React, { useState, useEffect } from 'react';

export default function AnalyticsPage({
  taskList,
  analyticsLoading,
  todayFocusSeconds,
  analyticsData,
  onRequestAnalytics,
  onNavigateToToday,
  onStartFirstFocus,
  triggerToast,
}) {
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!analyticsData && onRequestAnalytics) {
      onRequestAnalytics();
    }
  }, [analyticsData, onRequestAnalytics]);

  // Accurate task completion stats from DB (falls back to taskList only if analyticsData not loaded yet)
  const totalTasks = analyticsData?.totalTasks ?? taskList.length;
  const completedTasks = analyticsData?.completedTasks ?? taskList.filter(t => t.is_completed).length;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const activeHours = (todayFocusSeconds / 3600).toFixed(1);
  const streak = analyticsData?.streak || 0;
  const topTasks = analyticsData?.taskTimeData || [];

  // Real heatmap data or empty 0-intensity array (no fake random numbers)
  const heatMapDays = analyticsData?.heatMap || Array.from({ length: 30 }).map((_, i) => ({
    date: i + 1,
    intensity: 0
  }));

  const hasHeatMapData = heatMapDays.some(d => d.intensity > 0);

  const handleExportCSV = () => {
    setExporting(true);
    window.electronAPI.sendTaskAction("exportLogs");
    setTimeout(() => {
      setExporting(false);
      triggerToast("success", "Analytics data exported to CSV");
    }, 1000);
  };

  const getHeatMapColor = (intensity) => {
    switch (intensity) {
      case 3: return 'bg-tertiary';
      case 2: return 'bg-primary';
      case 1: return 'bg-secondary';
      default: return 'bg-surface-variant/40';
    }
  };

  const onTaskSec = analyticsData?.onTaskSeconds || 0;
  const offTaskSec = analyticsData?.offTaskSeconds || 0;
  const totalSec = onTaskSec + offTaskSec;
  const onTaskPct = totalSec > 0 ? Math.round((onTaskSec / totalSec) * 100) : 100;

  if (analyticsLoading) {
    return (
      <div className="w-full h-full pb-8">
        <div className="flex justify-between items-center mb-8 mt-2">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-1 h-6 rounded-full" style={{ background: "var(--primary)" }} />
              <h1 className="text-2xl font-bold text-on-surface" style={{ letterSpacing: "-0.025em" }}>Analytics</h1>
            </div>
            <p className="text-sm pl-4 text-on-surface-variant">Review your focus metrics and activity history.</p>
          </div>
        </div>
        <div className="max-w-7xl">
          <div className="rounded-2xl bg-surface-container border border-outline-variant/50 overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-outline-variant/60">
            {[1, 2, 3].map(i => (
              <div key={i} className="p-6 h-32 animate-pulse bg-surface-container" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const handleStartFirstSession = () => {
    const topTask = taskList.find((t) => !t.is_completed);
    if (topTask && onStartFirstFocus) {
      onStartFirstFocus(topTask);
    } else if (onNavigateToToday) {
      onNavigateToToday();
    }
  };

  return (
    <div className="w-full h-full pb-8">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4 mb-8 mt-2">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-1 h-6 rounded-full" style={{ background: "var(--primary)" }} />
            <h1 className="text-2xl font-bold text-on-surface" style={{ letterSpacing: "-0.025em" }}>Analytics</h1>
          </div>
          <p className="text-sm pl-4 text-on-surface-variant">Review your focus metrics and activity history.</p>
        </div>
        <button
          type="button"
          onClick={handleExportCSV}
          disabled={exporting}
          className="btn-secondary"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {exporting ? 'hourglass_empty' : 'download'}
          </span>
          <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter max-w-7xl">

        {/* Unified 3-Column Summary Strip */}
        <div className="lg:col-span-3 rounded-2xl bg-surface-container border border-outline-variant/50 overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-outline-variant/60">
            <div className="p-6 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">schedule</span>
                <span className="label-meta">Focus Time Today</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono-num text-[2rem] leading-none font-semibold text-on-surface">
                  {activeHours}
                </span>
                <span className="text-sm text-primary font-medium">hrs</span>
              </div>
            </div>

            <div className="p-6 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-tertiary" aria-hidden="true">check_circle</span>
                <span className="label-meta">Task Completion</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono-num text-[2rem] leading-none font-semibold text-on-surface">
                  {completionRate}
                </span>
                <span className="text-sm text-tertiary font-medium">%</span>
              </div>
            </div>

            <div className="p-6 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-secondary" aria-hidden="true">local_fire_department</span>
                <span className="label-meta">Current Streak</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono-num text-[2rem] leading-none font-semibold text-on-surface">
                  {streak}
                </span>
                <span className="text-sm text-secondary font-medium">days</span>
              </div>
            </div>
          </div>
        </div>

        {/* Heatmap Panel */}
        <div className="lg:col-span-2 rounded-2xl p-card-padding flex flex-col min-h-[240px] bg-surface-container border border-outline-variant/40 text-on-surface">
          <div className="flex justify-between items-center gap-3 mb-4">
            <h2 className="text-lg font-semibold text-on-surface flex items-center gap-2" style={{ letterSpacing: "-0.025em" }}>
              <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">calendar_month</span>
              Productivity Heatmap
            </h2>
            <span className="label-meta bg-surface-container-high px-3 py-1 rounded-full">Last 30 Days</span>
          </div>

          {!hasHeatMapData ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-on-surface-variant">
              <span className="material-symbols-outlined text-3xl mb-2 opacity-40" aria-hidden="true">date_range</span>
              <p className="text-sm text-center text-on-surface">No focus activity recorded in the past 30 days.</p>
              <p className="text-xs text-on-surface-variant text-center mt-1">
                Start a focus session to build your activity heatmap.
              </p>
              <button
                type="button"
                onClick={handleStartFirstSession}
                className="btn-focus mt-4 px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">rocket_launch</span>
                Start your first focus session
              </button>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center py-4">
              <div className="grid grid-cols-10 gap-2 w-full max-w-2xl">
                {heatMapDays.map((day, idx) => (
                  <div
                    key={idx}
                    className={`aspect-square rounded-md ${getHeatMapColor(day.intensity)} transition-transform duration-150 hover:scale-110 hover:shadow-lg cursor-pointer group relative`}
                  >
                    <div className="font-mono-num absolute -top-10 left-1/2 -translate-x-1/2 bg-surface text-on-surface text-xs px-2 py-1 rounded border border-outline/20 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-10">
                      {day.date}: {day.hours ?? (day.intensity * 2)} hrs
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Top Tasks Panel */}
        <div className="rounded-2xl p-card-padding flex flex-col min-h-[240px] bg-surface-container border border-outline-variant/40 text-on-surface">
          <h2 className="text-lg font-semibold text-on-surface mb-4 flex items-center gap-2" style={{ letterSpacing: "-0.025em" }}>
            <span className="material-symbols-outlined text-[20px] text-tertiary" aria-hidden="true">list_alt</span>
            Top Tasks
          </h2>

          <div className="flex flex-col gap-4 flex-1 justify-center">
            {topTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-on-surface-variant">
                <span className="material-symbols-outlined text-3xl mb-2 opacity-40" aria-hidden="true">assignment_turned_in</span>
                <p className="text-sm text-center">No task time recorded yet.</p>
              </div>
            ) : (
              topTasks.map((task, idx) => {
                const totalHours = topTasks.reduce((sum, t) => sum + t.hours, 0);
                const pct = totalHours > 0 ? Math.round((task.hours / totalHours) * 100) : 0;
                const colors = ['bg-tertiary', 'bg-primary', 'bg-secondary', 'bg-surface-variant', 'bg-on-surface'];
                const color = colors[idx % colors.length];
                const textColors = ['text-tertiary', 'text-primary', 'text-secondary', 'text-on-surface-variant', 'text-on-surface'];
                const textColor = textColors[idx % textColors.length];
                return (
                  <div key={idx} className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-on-surface font-medium truncate pr-2">{task.title}</span>
                      <span className={`font-mono-num ${textColor} font-semibold shrink-0`}>{task.hours} hrs</span>
                    </div>
                    <div className="w-full bg-surface-container-high rounded-full h-2 overflow-hidden">
                      <div className={`${color} h-full rounded-full`} style={{ width: `${pct}%` }}></div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Focus Efficiency (On-Task vs Off-Task) Panel */}
        <div className="lg:col-span-3 rounded-2xl p-card-padding flex flex-col bg-surface-container border border-outline-variant/40 text-on-surface">
          <h2 className="text-lg font-semibold text-on-surface mb-4 flex items-center gap-2" style={{ letterSpacing: "-0.025em" }}>
            <span className="material-symbols-outlined text-[20px] text-secondary" aria-hidden="true">pie_chart</span>
            Focus Time Distribution (On-Task vs Off-Task)
          </h2>

          <div className="flex flex-col md:flex-row items-center justify-between gap-6 bg-surface-container-high p-6 rounded-xl">
            <div className="flex flex-col items-center md:items-start space-y-1">
              <span className="label-meta">Overall Focus Ratio</span>
              <div className="flex items-baseline gap-2">
                <span className="font-mono-num text-[2rem] leading-none font-semibold text-tertiary">{onTaskPct}%</span>
                <span className="text-sm text-on-surface-variant font-medium">On-Task</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-3">
              <div className="flex justify-between text-xs font-semibold font-mono-num">
                <span className="text-tertiary">Focused: {Math.round(onTaskSec / 60)} mins</span>
                <span className="text-error">Distracted: {Math.round(offTaskSec / 60)} mins</span>
              </div>
              <div className="w-full bg-error-container/40 rounded-full h-4 overflow-hidden flex">
                <div
                  className="bg-tertiary h-full w-full origin-left transition-transform duration-300 rounded-l-full"
                  style={{ transform: `scaleX(${onTaskPct / 100})` }}
                  title={`On-Task: ${onTaskPct}%`}
                ></div>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
