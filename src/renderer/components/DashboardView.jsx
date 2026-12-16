import React, { useState, useMemo, useCallback, useEffect, lazy, Suspense } from 'react';
import CollapsiblePanel from './CollapsiblePanel';
import DailyReviewSection from './DailyReviewSection.jsx';
import TaskRow from './TaskRow.jsx';
import { PRIORITY_HEX } from '../constants/priority';

const AppSelectionModal = lazy(() => import('./AppSelectionModal.jsx'));

export default function DashboardView({
  taskList,
  tasksTotal = 0,
  onLoadMoreTasks,
  tasksLoading,
  activeTask,
  isFocusActive,
  monitorUpdate,
  focusMessages,
  analyticsData,
  onRequestAnalytics,
  triggerToast,
  isBeginnerMode = false,
}) {
  const [taskTitle, setTaskTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [taskType, setTaskType] = useState("One-Time");
  const [taskPriority, setTaskPriority] = useState("Medium");
  const [taskDeadline, setTaskDeadline] = useState("");
  const [taskTags, setTaskTags] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filterPriority, setFilterPriority] = useState("");
  const [sortBy, setSortBy] = useState("created");
  const [selectedTask, setSelectedTask] = useState(null);
  const [researchTips, setResearchTips] = useState(null);
  const [taskTimeBreakdown, setTaskTimeBreakdown] = useState(null);
  const [quickWinsCount, setQuickWinsCount] = useState(() => {
    const val = parseInt(localStorage.getItem('orbit_quick_wins') || '0', 10);
    return Number.isNaN(val) ? 0 : val;
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm), 150);
    return () => clearTimeout(t);
  }, [searchTerm]);
  
  const [editingTargetApps, setEditingTargetApps] = useState(false);
  const [editTargetAppsValue, setEditTargetAppsValue] = useState("");

  const [showAppModal, setShowAppModal] = useState(false);
  const [pendingFocusTaskId, setPendingFocusTaskId] = useState(null);

  // Power-User Features: Multi-selection & Custom Desktop Context Menu
  const titleInputRef = React.useRef(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState(new Set());
  const [contextMenu, setContextMenu] = useState(null);

  const [createPanelOpen, setCreatePanelOpen] = useState(false);

  // Keyboard Navigation: Ctrl+N focuses task input, Ctrl+Q triggers Quick Win, Escape dismisses menus
  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.altKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setCreatePanelOpen(true);
        setTimeout(() => {
          titleInputRef.current?.focus();
        }, 50);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'q' && selectedTask && !selectedTask.is_completed) {
        e.preventDefault();
        handleQuickWin(selectedTask);
      }
      if (e.key === 'Escape') {
        if (contextMenu) setContextMenu(null);
        if (selectedTaskIds.size > 0) setSelectedTaskIds(new Set());
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [contextMenu, selectedTaskIds, selectedTask]);

  // Dismiss context menu on click outside
  React.useEffect(() => {
    const handleClickOutside = () => {
      if (contextMenu) setContextMenu(null);
    };
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, [contextMenu]);

  const toggleSelectTask = useCallback((taskId, e) => {
    e.stopPropagation();
    setSelectedTaskIds(prev => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }, []);

  const toggleSelectAll = () => {
    if (selectedTaskIds.size === filteredTasks.length) {
      setSelectedTaskIds(new Set());
    } else {
      setSelectedTaskIds(new Set(filteredTasks.map(t => t.id)));
    }
  };

  const handleBatchComplete = () => {
    if (selectedTaskIds.size === 0) return;
    const ids = Array.from(selectedTaskIds);
    window.electronAPI.sendTaskAction("batchCompleteTasks", { taskIds: ids });
    triggerToast("success", `Completed ${ids.length} mission(s)`);
    setSelectedTaskIds(new Set());
  };

  const handleBatchDelete = () => {
    if (selectedTaskIds.size === 0) return;
    const ids = Array.from(selectedTaskIds);
    window.electronAPI.sendTaskAction("batchDeleteTasks", { taskIds: ids });
    triggerToast("success", `Deleted ${ids.length} mission(s)`);
    setSelectedTaskIds(new Set());
  };

  const handleTaskContextMenu = useCallback((e, task) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: Math.min(e.clientX, window.innerWidth - 200),
      y: Math.min(e.clientY, window.innerHeight - 240),
      task
    });
  }, []);

  const handleStartFocusWithApps = useCallback((taskId) => {
    setPendingFocusTaskId(taskId);
    setShowAppModal(true);
  }, []);

  const handleAppSelectionConfirm = ({ filterMode, allowedApps }) => {
    const appString = allowedApps.join(',');
    window.electronAPI.sendTaskAction("editTask", {
      taskId: pendingFocusTaskId,
      updates: { target_apps: appString }
    });
    
    setTimeout(() => {
      window.electronAPI.sendTaskAction("startFocus", { taskId: pendingFocusTaskId });
      setShowAppModal(false);
      setPendingFocusTaskId(null);
    }, 300);
  };

  const handleSaveTargetApps = () => {
    window.electronAPI.sendTaskAction("editTask", { 
      taskId: selectedTask.id, 
      updates: { target_apps: editTargetAppsValue } 
    });
    setEditingTargetApps(false);
  };

  const selectedTaskId = selectedTask?.id ?? null;

  useEffect(() => {
    window.electronAPI.onReceiveFromMain("task-created", (data) => {
      if (data?.taskId) {
        triggerToast("success", `Created "${data.title}"`, {
          actionLabel: "Begin Focus",
          onAction: () => handleStartFocusWithApps(data.taskId),
        });
      }
    });
  }, [triggerToast, handleStartFocusWithApps]);

  useEffect(() => {
    window.electronAPI.onReceiveFromMain("research-complete", (data) => {
      if (selectedTaskId && data.taskId === selectedTaskId) {
        setResearchTips(data.tips);
      }
    });

    window.electronAPI.onReceiveFromMain("task-time-breakdown", (data) => {
      if (selectedTaskId && data.taskId === selectedTaskId) {
        setTaskTimeBreakdown(data);
      }
    });

    window.electronAPI.onReceiveFromMain("task-detail", ({ task }) => {
      if (selectedTaskId && task && task.id === selectedTaskId) {
        setSelectedTask(task);
      }
    });
  }, [selectedTaskId]);

  const handleCreateTask = (e) => {
    e.preventDefault();
    setTitleTouched(true);

    const trimmedTitle = taskTitle.trim();
    if (!trimmedTitle) {
      return;
    }

    const parsedTags = taskTags ? JSON.stringify(taskTags.split(',').map(t => t.trim()).filter(Boolean)) : "[]";

    const payload = {
      title: trimmedTitle,
      description: "",
      priority: taskPriority,
      taskType: taskType,
      targetApps: "",
      color: PRIORITY_HEX[taskPriority] || PRIORITY_HEX.Medium,
      intervalDays: 1,
      tags: parsedTags,
      notes: "",
      deadline: taskDeadline || null
    };

    if (window.electronAPI && window.electronAPI.sendTaskAction) {
      try {
        window.electronAPI.sendTaskAction("createTask", payload);
        setTaskTitle("");
        setTitleTouched(false);
        setTaskPriority("Medium");
        setTaskType("One-Time");
        setTaskDeadline("");
        setTaskTags("");
      } catch (error) {
        console.error("Failed to send createTask IPC:", error);
        triggerToast("error", "Failed to create task. Please try again.");
      }
    }
  };

  const handleQuickWin = (task) => {
    window.electronAPI.sendTaskAction("completeTask", { taskId: task.id });
    const nextCount = quickWinsCount + 1;
    setQuickWinsCount(nextCount);
    localStorage.setItem('orbit_quick_wins', String(nextCount));
    triggerToast("success", `Quick Win! "${task.title}" done (${nextCount} total).`);
    if (selectedTask && selectedTask.id === task.id) {
      setSelectedTask(null);
    }
  };

  const handleCompleteTask = useCallback((taskId) => {
    window.electronAPI.sendTaskAction("completeTask", { taskId });
    setSelectedTask(prev => (prev && prev.id === taskId ? null : prev));
  }, []);

  const handleDeleteTask = useCallback((taskId) => {
    window.electronAPI.sendTaskAction("deleteTask", { taskId });
    setSelectedTask(prev => (prev && prev.id === taskId ? null : prev));
  }, []);

  const startFocus = useCallback((taskId) => {
    window.electronAPI.sendTaskAction("startFocus", { taskId });
  }, []);

  const stopFocus = useCallback(() => {
    window.electronAPI.sendTaskAction("stopFocus");
  }, []);

  const openTaskDetails = useCallback((task) => {
    setSelectedTask(task);
    setResearchTips(null);
    setTaskTimeBreakdown(null);
    window.electronAPI.sendTaskAction("getTask", { taskId: task.id });
    window.electronAPI.sendTaskAction("getResearch", { taskId: task.id });
    window.electronAPI.sendTaskAction("getTaskTimeBreakdown", { taskId: task.id });
  }, []);

  // If a task is selected, show the Task Details view
  if (selectedTask) {
    const isThisTaskActive = activeTask && activeTask.id === selectedTask.id;
    return (
      <div className="w-full h-full pb-8 animate-fade-in relative">
        <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 py-3 mb-4 border-b border-outline-variant/40 bg-background/95 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setSelectedTask(null)}
            className="text-on-surface-variant hover:text-primary flex items-center gap-2 transition-colors cursor-pointer min-h-[40px] px-2 rounded-lg"
          >
            <span className="material-symbols-outlined">arrow_back</span>
            <span className="font-label-md font-semibold">Back to Tasks</span>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            {!selectedTask.is_completed && (
              isThisTaskActive ? (
                <button
                  type="button"
                  onClick={stopFocus}
                  className="bg-error-container text-on-error-container px-4 py-2 rounded-xl font-label-md font-bold cursor-pointer min-h-[44px] flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]">stop_circle</span>
                  Stop Focus
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startFocus(selectedTask.id)}
                  className="btn-focus px-4 py-2 rounded-xl font-label-md font-bold cursor-pointer min-h-[44px] flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]">rocket_launch</span>
                  Begin Focus
                </button>
              )
            )}
            {!selectedTask.is_completed && (
              <button
                type="button"
                onClick={() => handleQuickWin(selectedTask)}
                title="2-Minute Rule: Complete as Quick Win (Ctrl+Q)"
                className="bg-surface-container text-on-surface hover:bg-surface-container-high px-3 py-2 rounded-xl font-label-md cursor-pointer min-h-[44px] flex items-center gap-1.5 border border-outline-variant"
              >
                <span className="material-symbols-outlined text-[18px] text-secondary">bolt</span>
                Quick Win
              </button>
            )}
            {!selectedTask.is_completed && (
              <button
                type="button"
                onClick={() => handleCompleteTask(selectedTask.id)}
                className="bg-tertiary-container hover:bg-tertiary text-on-tertiary-container px-4 py-2 rounded-xl transition-colors flex items-center gap-2 font-label-md cursor-pointer min-h-[44px]"
              >
                <span className="material-symbols-outlined text-[20px]">check</span> Complete
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDeleteTask(selectedTask.id)}
              aria-label="Delete task"
              className="bg-error-container hover:bg-error text-on-error-container px-4 py-2 rounded-xl transition-colors flex items-center gap-2 font-label-md cursor-pointer min-h-[44px]"
            >
              <span className="material-symbols-outlined text-[20px]">delete</span>
            </button>
          </div>
        </div>

        <div className="mb-6">
          <h2 className="text-headline-lg font-headline-lg font-bold text-on-surface tracking-tight">{selectedTask.title}</h2>
          <div className="flex gap-2 mt-2">
            <span className="bg-surface-variant text-on-surface px-2.5 py-1 rounded text-xs font-bold uppercase">{selectedTask.priority}</span>
            <span className="bg-surface-variant text-on-surface px-2.5 py-1 rounded text-xs font-bold uppercase">{selectedTask.type}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter">
          <div className="lg:col-span-2 flex flex-col gap-gutter">
            <div className="bg-surface-container rounded-2xl border border-outline/20 p-card-padding">
              <h3 className="text-headline-md font-headline-md font-semibold text-on-surface mb-4 flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">target</span> Focus Session
              </h3>
              
              {isThisTaskActive ? (
                <div className="bg-primary/10 border border-primary/20 rounded-xl p-6 flex flex-col items-center justify-center relative overflow-hidden">
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-primary/20 via-background/0 to-background/0 pulse-glow pointer-events-none"></div>
                  
                  <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center mb-4 z-10 animate-bounce">
                    <span className="material-symbols-outlined text-primary text-3xl">track_changes</span>
                  </div>
                  <h4 className="text-headline-md font-bold text-primary z-10">Focus Active</h4>
                  <p className="text-body-md text-on-surface-variant mb-6 text-center max-w-md z-10 mt-2">
                    Tracking active window focus. Stay focused on your target applications.
                  </p>
                  
                  {monitorUpdate && (
                    <div className="w-full bg-surface-variant/50 rounded-lg p-3 text-center z-10 mb-6 font-mono text-sm border border-outline/20">
                      <span className="text-on-surface-variant">Active Window: </span>
                      <span className={monitorUpdate.isOnTask ? "text-tertiary font-bold" : "text-error font-bold"}>
                        {monitorUpdate.appName} {monitorUpdate.isOnTask ? "(Focused)" : "(Distracted)"}
                      </span>
                    </div>
                  )}

                  <button onClick={stopFocus} className="bg-surface text-on-surface border border-outline/20 hover:bg-error hover:text-on-error hover:border-error px-6 py-2.5 rounded-xl transition-all font-label-md z-10 shadow-lg cursor-pointer active:scale-95">
                    Stop Focus
                  </button>
                </div>
              ) : (
                <div className="bg-surface border border-outline/20 rounded-xl p-6 flex flex-col items-center justify-center">
                  <p className="text-body-md text-on-surface-variant mb-6 text-center max-w-md">
                    Start a focus session to track your time and monitor distractions for this task.
                  </p>
                  <button onClick={() => startFocus(selectedTask.id)} className="bg-primary hover:bg-primary-fixed text-on-primary font-bold px-8 py-3 rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer active:scale-95">
                    <span className="material-symbols-outlined">rocket_launch</span> Start Focus
                  </button>
                </div>
              )}
            </div>

            {/* Research Panel */}
            <div className="bg-surface-container rounded-2xl border border-outline/20 p-card-padding">
              <h3 className="text-headline-md font-headline-md font-semibold text-on-surface mb-4 flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary">travel_explore</span> Research & Tips
              </h3>
              
              {researchTips ? (
                <div className="space-y-4">
                  <p className="text-body-md text-on-surface-variant">{researchTips.summary}</p>
                  {researchTips.actionableTips && (
                    <div className="bg-surface p-4 rounded-xl border border-outline/20">
                      <h4 className="text-label-md font-bold text-secondary mb-2 uppercase tracking-wider">Top Tips</h4>
                      <ul className="list-disc list-inside text-body-md text-on-surface-variant space-y-1">
                        {researchTips.actionableTips.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {researchTips.bestPractices && (
                    <div className="bg-surface p-4 rounded-xl border border-outline/20">
                      <h4 className="text-label-md font-bold text-tertiary mb-2 uppercase tracking-wider">Best Practices</h4>
                      <ul className="list-disc list-inside text-body-md text-on-surface-variant space-y-1">
                        {researchTips.bestPractices.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-center p-8 bg-surface rounded-xl border border-outline/20">
                  <div className="flex flex-col items-center gap-3">
                    <span className="material-symbols-outlined text-on-surface-variant animate-spin">sync</span>
                    <span className="text-on-surface-variant text-label-md">Gathering task tips...</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-gutter">
            <div className="bg-surface-container rounded-2xl border border-outline/20 p-card-padding">
              <h3 className="text-headline-md font-headline-md font-semibold text-on-surface mb-4 flex items-center gap-2">
                <span className="material-symbols-outlined text-on-surface-variant">tune</span> Task Details
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="text-label-sm font-label-sm text-on-surface-variant block mb-1">Priority</label>
                  <div className="bg-surface p-2 rounded-lg text-body-md text-on-surface border border-outline/20">{selectedTask.priority}</div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-label-sm font-label-sm text-on-surface-variant block">Target Applications</label>
                    {!editingTargetApps ? (
                      <button 
                        onClick={() => {
                          setEditTargetAppsValue(selectedTask.target_apps || "");
                          setEditingTargetApps(true);
                        }}
                        className="text-[10px] text-primary hover:text-primary-fixed uppercase font-bold tracking-wider cursor-pointer"
                      >
                        Edit
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <button 
                          onClick={handleSaveTargetApps}
                          className="text-[10px] text-tertiary hover:text-tertiary-fixed uppercase font-bold tracking-wider cursor-pointer"
                        >
                          Save
                        </button>
                        <button 
                          onClick={() => setEditingTargetApps(false)}
                          className="text-[10px] text-on-surface-variant hover:text-on-surface uppercase font-bold tracking-wider cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                  
                  {!editingTargetApps ? (
                    <div className="bg-surface p-2 rounded-lg text-body-md text-on-surface border border-outline/20 min-h-[40px]">
                      {selectedTask.target_apps || "Any (All activity tracked)"}
                    </div>
                  ) : (
                    <input 
                      type="text"
                      className="w-full bg-surface border border-primary text-on-surface font-body-md rounded-lg px-2 py-2 focus:outline-none"
                      value={editTargetAppsValue}
                      onChange={(e) => setEditTargetAppsValue(e.target.value)}
                      placeholder="e.g. code.exe,chrome.exe"
                      autoFocus
                    />
                  )}
                </div>

                <div>
                  <label className="text-label-sm font-label-sm text-on-surface-variant block mb-1">Time Tracked</label>
                  {taskTimeBreakdown ? (
                    <div className="bg-surface p-3 rounded-lg border border-outline/20 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-tertiary font-bold flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-tertiary"></span> Focused:
                        </span>
                        <span className="font-mono text-on-surface font-semibold">
                          {Math.floor(taskTimeBreakdown.onTaskSeconds / 60)}m {taskTimeBreakdown.onTaskSeconds % 60}s
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-error font-bold flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-error"></span> Off-Task:
                        </span>
                        <span className="font-mono text-on-surface font-semibold">
                          {Math.floor(taskTimeBreakdown.offTaskSeconds / 60)}m {taskTimeBreakdown.offTaskSeconds % 60}s
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-surface p-3 rounded-lg border border-outline/20 text-xs text-on-surface-variant italic">
                      Fetching focus metrics...
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Helper function for deadline badges
  const renderDeadlineBadge = (deadlineStr) => {
    if (!deadlineStr) return null;
    try {
      const dl = new Date(deadlineStr);
      const now = new Date();
      const diffMs = dl - now;
      const diffHours = Math.round(diffMs / (1000 * 60 * 60));
      
      if (diffMs < 0) {
        return <span className="text-[10px] bg-error/20 text-error px-2 py-0.5 rounded font-bold uppercase">Overdue!</span>;
      }
      if (diffHours < 24) {
        return <span className="text-[10px] bg-secondary/20 text-secondary px-2 py-0.5 rounded font-bold uppercase">Due in {diffHours}h</span>;
      }
      const diffDays = Math.round(diffHours / 24);
      return <span className="text-[10px] bg-tertiary/20 text-tertiary px-2 py-0.5 rounded font-bold uppercase">Due in {diffDays}d</span>;
    } catch (e) {
      return null;
    }
  };

  const renderTags = (tagsStr) => {
    if (!tagsStr) return null;
    try {
      const arr = JSON.parse(tagsStr);
      if (!Array.isArray(arr) || arr.length === 0) return null;
      return arr.map((tag, idx) => (
        <span key={idx} className="text-[9px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-mono">
          #{tag}
        </span>
      ));
    } catch (e) {
      return null;
    }
  };

  const filteredTasks = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return taskList
      .filter(t => !t.is_completed)
      .filter(t => q === "" || t.title.toLowerCase().includes(q))
      .filter(t => filterPriority === "" || t.priority === filterPriority)
      .sort((a, b) => {
        if (sortBy === "priority") {
          const pMap = { High: 3, Medium: 2, Low: 1 };
          return (pMap[b.priority] || 0) - (pMap[a.priority] || 0);
        }
        if (sortBy === "dueDate") {
          if (!a.deadline) return 1;
          if (!b.deadline) return -1;
          return new Date(a.deadline) - new Date(b.deadline);
        }
        return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      });
  }, [taskList, debouncedSearch, filterPriority, sortBy]);

  // Dashboard View Main
  return (
    <div className="w-full h-full pb-8">
      {/* Header */}
      <div className="mb-6 mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-1 h-6 rounded-full" style={{ background: "var(--primary)" }} />
            <h2 className="text-2xl font-extrabold tracking-tight text-on-surface" style={{ letterSpacing: "-0.03em" }}>Today</h2>
          </div>
          <p className="text-sm pl-4 text-on-surface-variant">Manage and track your active tasks.</p>
        </div>
        {quickWinsCount > 0 && (
          <div className="text-xs font-semibold text-on-surface-variant bg-surface-container px-3 py-1.5 rounded-xl border border-outline-variant/50 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-secondary">bolt</span>
            <span>{quickWinsCount} quick wins</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter auto-rows-max max-w-7xl">
        <div className="lg:col-span-2 flex flex-col gap-gutter">
          
          {/* Create Task Form Panel (collapsed by default to reduce working memory load) */}
          <CollapsiblePanel title="Create Task" icon="add_circle" defaultOpen={false} forceOpen={createPanelOpen}>
            <form onSubmit={handleCreateTask} className="space-y-3" noValidate>
              <div>
                <label htmlFor="task-title" className="block text-xs font-semibold text-on-surface-variant mb-1">
                  Task Title <span className="text-error">*</span>
                </label>
                <input
                  id="task-title"
                  ref={titleInputRef}
                  type="text"
                  placeholder="e.g., Review Networking Assignment (Ctrl+N)"
                  className="input-premium"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  onBlur={() => setTitleTouched(true)}
                  aria-invalid={titleTouched && !taskTitle.trim()}
                  aria-describedby={titleTouched && !taskTitle.trim() ? "task-title-error" : undefined}
                  required
                />
                {titleTouched && !taskTitle.trim() && (
                  <p id="task-title-error" className="text-xs text-error font-medium mt-1">
                    Task title is required.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
                <div>
                  <label htmlFor="task-deadline" className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Due Date
                  </label>
                  <input
                    id="task-deadline"
                    type="datetime-local"
                    className="input-premium text-xs"
                    value={taskDeadline}
                    onChange={(e) => setTaskDeadline(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="task-tags" className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Tags
                  </label>
                  <input
                    id="task-tags"
                    type="text"
                    placeholder="e.g., coding, study"
                    className="input-premium text-xs"
                    value={taskTags}
                    onChange={(e) => setTaskTags(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="task-priority" className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Priority
                  </label>
                  <select
                    id="task-priority"
                    className="input-premium text-xs cursor-pointer"
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value)}
                  >
                    <option value="High">High Priority</option>
                    <option value="Medium">Medium Priority</option>
                    <option value="Low">Low Priority</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="task-type" className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Schedule
                  </label>
                  <select
                    id="task-type"
                    className="input-premium text-xs cursor-pointer"
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value)}
                  >
                    <option value="One-Time">One-Time</option>
                    <option value="Daily">Daily</option>
                    <option value="Recurring">Recurring</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={!taskTitle.trim()}
                className="btn-primary w-full justify-center text-sm py-2.5"
              >
                <span className="material-symbols-outlined text-[18px]">add_circle</span>
                Create Task
              </button>
            </form>
          </CollapsiblePanel>

          {/* Task List Panel */}
          <CollapsiblePanel title="Active Tasks" icon="task_alt" badge={taskList.filter(t => !t.is_completed).length}>
            <div className="flex flex-col sm:flex-row items-center gap-2.5 mb-4">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-xs px-2.5 py-2 rounded-lg border border-outline/20 bg-surface hover:bg-surface-variant/30 text-on-surface-variant flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  title="Toggle select all tasks"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {selectedTaskIds.size > 0 && selectedTaskIds.size === filteredTasks.length
                      ? "check_box"
                      : selectedTaskIds.size > 0
                      ? "indeterminate_check_box"
                      : "check_box_outline_blank"}
                  </span>
                  <span className="hidden sm:inline">Select All</span>
                </button>
                <input
                  type="text"
                  placeholder="Filter missions..."
                  className="input-premium text-xs flex-1"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 w-full sm:w-auto ml-auto">
                <select
                  className="input-premium text-xs cursor-pointer"
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value)}
                >
                  <option value="">All Priorities</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
                <select
                  className="input-premium text-xs cursor-pointer"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                >
                  <option value="created">Most Recent</option>
                  <option value="priority">By Priority</option>
                  <option value="dueDate">By Due Date</option>
                </select>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar max-h-[450px]">
              {tasksLoading ? (
                <div className="space-y-3 flex-1">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="h-12 bg-surface rounded-xl animate-pulse" />
                  ))}
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="w-full h-full flex flex-col items-center justify-center text-on-surface-variant p-8">
                  <span className="material-symbols-outlined text-4xl mb-3 opacity-50">done_all</span>
                  <p className="text-body-md text-center">No matching tasks found.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {filteredTasks.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      isActive={Boolean(activeTask && activeTask.id === task.id)}
                      isSelected={selectedTaskIds.has(task.id)}
                      onOpenDetails={openTaskDetails}
                      onContextMenu={handleTaskContextMenu}
                      onToggleSelect={toggleSelectTask}
                      onComplete={handleCompleteTask}
                      onStartFocus={handleStartFocusWithApps}
                      onStopFocus={stopFocus}
                    />
                  ))}
                  {tasksTotal > taskList.length && onLoadMoreTasks && (
                    <button
                      type="button"
                      onClick={onLoadMoreTasks}
                      className="mt-2 w-full py-2 rounded-xl bg-surface hover:bg-surface-container-high text-xs font-semibold text-primary border border-outline-variant cursor-pointer"
                    >
                      Show more ({taskList.length} of {tasksTotal})
                    </button>
                  )}
                </div>
              )}
            </div>
          </CollapsiblePanel>
        </div>

        {/* Right Column: Daily Review & Daily Insights */}
        <div className="flex flex-col gap-gutter">
          <DailyReviewSection triggerToast={triggerToast} />

          {!isBeginnerMode && (
            <CollapsiblePanel title="Daily Insights" icon="lightbulb" defaultOpen={false} onOpen={() => onRequestAnalytics?.()}>
            <div className="flex flex-col gap-3">
              <div className="bg-surface p-3.5 rounded-xl border border-outline/10 flex gap-3">
                <span className="material-symbols-outlined text-secondary mt-0.5 text-lg">trending_up</span>
                <div>
                  <p className="text-label-md font-bold text-on-surface text-xs">Peak Focus Time</p>
                  <p className="text-body-sm text-on-surface-variant mt-0.5 text-xs">
                    {analyticsData?.insights?.peakHour != null 
                      ? `You are most productive around ${analyticsData.insights.peakHour}:00. Schedule complex missions then.` 
                      : 'Not enough data to determine peak focus time.'}
                  </p>
                </div>
              </div>
              
              <div className="bg-surface p-3.5 rounded-xl border border-outline/10 flex gap-3">
                <span className="material-symbols-outlined text-primary mt-0.5 text-lg">info</span>
                <div>
                  <p className="text-label-md font-bold text-on-surface text-xs">Top Mission</p>
                  <p className="text-body-sm text-on-surface-variant mt-0.5 text-xs">
                    {analyticsData?.insights?.topTask && analyticsData.insights.topTask !== 'None'
                      ? `You've spent the most time on "${analyticsData.insights.topTask}" today.`
                      : `No missions focused on yet today.`}
                  </p>
                </div>
              </div>

              <div className="bg-surface p-3.5 rounded-xl border border-outline/10 flex gap-3">
                <span className="material-symbols-outlined text-error mt-0.5 text-lg">warning</span>
                <div>
                  <p className="text-label-md font-bold text-on-surface text-xs">Distractions</p>
                  <p className="text-body-sm text-on-surface-variant mt-0.5 text-xs">
                    {analyticsData?.insights?.distractionCount != null
                      ? `You've drifted off-task ${analyticsData.insights.distractionCount} times today.`
                      : `No distractions detected yet.`}
                  </p>
                </div>
              </div>
            </div>
          </CollapsiblePanel>
          )}
        </div>
      </div>

      {/* Floating Batch Action Toolbar */}
      {selectedTaskIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-surface-container-high border border-outline/30 px-5 py-2.5 rounded-2xl shadow-2xl backdrop-blur-md flex items-center gap-3 animate-fade-in">
          <div className="flex items-center gap-1.5 text-xs font-bold text-on-surface">
            <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary font-mono text-[11px]">
              {selectedTaskIds.size}
            </span>
            <span>selected</span>
          </div>
          <div className="h-4 w-px bg-outline/20" />
          <button
            onClick={handleBatchComplete}
            className="flex items-center gap-1 text-xs font-bold text-tertiary hover:bg-tertiary/10 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">check_circle</span>
            Complete All
          </button>
          <button
            onClick={handleBatchDelete}
            className="flex items-center gap-1 text-xs font-bold text-error hover:bg-error/10 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">delete</span>
            Delete All
          </button>
          <button
            onClick={() => setSelectedTaskIds(new Set())}
            className="text-xs text-on-surface-variant hover:text-on-surface px-2 py-1 transition-all cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {/* Desktop Right-Click Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-50 rounded-xl py-1.5 shadow-2xl border text-xs min-w-[190px] animate-fade-in backdrop-blur-md"
          style={{
            top: contextMenu.y,
            left: contextMenu.x,
            background: "var(--surface-container-high)",
            borderColor: "var(--outline-variant)"
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1 font-bold truncate text-[11px] text-on-surface-variant border-b border-outline-variant/30 mb-1">
            {contextMenu.task.title}
          </div>
          <button
            onClick={() => {
              handleStartFocusWithApps(contextMenu.task.id);
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:bg-surface-variant/40 text-on-surface cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm text-primary">rocket_launch</span>
            Start Focus
          </button>
          <button
            onClick={() => {
              openTaskDetails(contextMenu.task);
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:bg-surface-variant/40 text-on-surface cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm text-secondary">tune</span>
            View Details
          </button>
          <button
            onClick={() => {
              handleCompleteTask(contextMenu.task.id);
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:bg-surface-variant/40 text-on-surface cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm text-tertiary">check_circle</span>
            Mark Complete
          </button>
          <button
            onClick={() => {
              if (navigator.clipboard) {
                navigator.clipboard.writeText(contextMenu.task.title);
                triggerToast("success", "Task title copied to clipboard");
              }
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:bg-surface-variant/40 text-on-surface cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm text-on-surface-variant">content_copy</span>
            Copy Title
          </button>
          <div className="border-t border-outline-variant/30 my-1" />
          <button
            onClick={() => {
              handleDeleteTask(contextMenu.task.id);
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:bg-error-container text-error cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">delete</span>
            Delete Task
          </button>
        </div>
      )}

      {showAppModal && (
        <Suspense fallback={null}>
          <AppSelectionModal
            taskId={pendingFocusTaskId}
            onConfirm={handleAppSelectionConfirm}
            onCancel={() => { setShowAppModal(false); setPendingFocusTaskId(null); }}
          />
        </Suspense>
      )}
    </div>
  );
}
