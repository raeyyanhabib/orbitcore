# server/monitor.py
# Core subprocess monitor for OrbitCore.
# Coordinates single-writer SQLite worker, lazy Windows/DDG imports,
# event-driven focus tracking, batched logging, and stdio IPC.

import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

import argparse
import atexit
import importlib.util
import json
import random
import threading
import time
import traceback
from datetime import datetime

import db
from dbworker import DBWorker

# Lazy-loaded Windows API modules (loaded on first startFocus / beep)
_win32_loaded = False
_win32_available = False
win32gui = None
win32process = None
psutil = None
winsound = None

# Fast availability check for DuckDuckGo without importing heavy HTTP stack at startup
_ddg_spec_exists = importlib.util.find_spec("duckduckgo_search") is not None


def _ensureWin32():
    global _win32_loaded, _win32_available, win32gui, win32process, psutil, winsound
    if _win32_loaded:
        return _win32_available
    _win32_loaded = True
    try:
        import win32gui as _wg
        import win32process as _wp
        import psutil as _ps
        import winsound as _ws
        win32gui, win32process, psutil, winsound = _wg, _wp, _ps, _ws
        _win32_available = True
    except ImportError:
        _win32_available = False
    return _win32_available


# Global state
dbFilePath = "orbit_tracker.db"
logFilePath = "orbit_tracker.log"
dbWorker = None

activeTask = None
focusSessionId = 0
focusStopEvent = threading.Event()
focusStopEvent.set()  # Idle initially
monitorThread = None
soundThread = None
_focusLock = threading.Lock()

# Cached settings
cachedCheckInterval = 3.0
cachedFocusModeType = "advisory"
cachedResearchEnabled = True

# Analytics cache (keyed by dayRange; cleared on DB mutations / log flushes)
_analyticsCache = {}
_analyticsCacheLock = threading.Lock()

# Stdout synchronization and activity timestamp (for smart heartbeat)
_stdoutLock = threading.Lock()
_lastStdoutTime = 0.0

# Deadline reminder deduplication: set of (taskId, bucketKey)
_notifiedDeadlines = set()


def invalidateAnalyticsCache():
    with _analyticsCacheLock:
        _analyticsCache.clear()


def sanitizeWindowTitle(title):
    if not title:
        return ""
    cleaned = "".join(ch for ch in title if ch.isprintable())
    if "?" in cleaned:
        cleaned = cleaned.split("?")[0]
    return cleaned.strip()[:60]


def writeToLog(level, message):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    logLine = f"[{timestamp}] [{level}] [Python.Monitor] {message}\n"
    try:
        with open(logFilePath, "a", encoding="utf-8") as logFile:
            logFile.write(logLine)
    except Exception:
        pass


def sendToElectron(channel, data):
    global _lastStdoutTime
    payload = json.dumps({"channel": channel, "data": data}) + "\n"
    with _stdoutLock:
        sys.stdout.write(payload)
        sys.stdout.flush()
        _lastStdoutTime = time.time()


def getActiveWindowDetails():
    if not _ensureWin32():
        return "mock_app.exe", "Mock Window Title"
    try:
        windowHandle = win32gui.GetForegroundWindow()
        if not windowHandle:
            return None, None
        _, processId = win32process.GetWindowThreadProcessId(windowHandle)
        process = psutil.Process(processId)
        processName = process.name().lower()
        windowTitle = win32gui.GetWindowText(windowHandle)
        return processName, sanitizeWindowTitle(windowTitle)
    except Exception as error:
        writeToLog("WARNING", f"Failed to retrieve active window: {error}")
        return None, None


def performWebResearch(taskId, taskTitle, taskDescription=""):
    writeToLog("INFO", f"Triggering web research for task: '{taskTitle}'")

    userOccupation = ""
    try:
        settingsMap = dbWorker.submit(db.getSettings)
        userOccupation = settingsMap.get("userOccupation", "")
    except Exception as e:
        writeToLog("WARNING", f"Could not read userOccupation for research: {e}")

    searchQuery = f"how to {taskTitle}"
    if userOccupation:
        occLower = userOccupation.lower().strip()
        if occLower == "student":
            searchQuery += " study tips for students"
        elif occLower == "professional":
            searchQuery += " best practices for professionals"
        elif occLower == "freelancer":
            searchQuery += " workflow for freelancers"
        else:
            searchQuery += f" for {userOccupation}"
    if taskDescription:
        searchQuery += f" {taskDescription}"

    tipsResult = {
        "summary": f"Tips and best practices for completing '{taskTitle}'.",
        "actionableTips": [
            "Break the goal down into 15-minute sub-tasks.",
            "Minimize phone alerts and desktop distractions before starting.",
            "Set a clear definition of done for this session.",
        ],
        "bestPractices": [
            "Use active recall or focused coding/work sprints.",
            "Take 5-minute physical breaks between deep focus blocks.",
        ],
        "commonMistake": "Overestimating progress during the first hour and losing momentum.",
    }

    if _ddg_spec_exists:
        try:
            from duckduckgo_search import DDGS
            searchResults = []
            try:
                ddgs = DDGS()
                searchResults = list(ddgs.text(searchQuery, max_results=3))
            except Exception:
                try:
                    with DDGS() as ddgs:
                        searchResults = list(ddgs.text(searchQuery, max_results=3))
                except Exception as innerErr:
                    writeToLog("WARNING", f"DuckDuckGo search error: {innerErr}")

            if searchResults:
                snippets = [r.get("body", "").strip() for r in searchResults if r.get("body")]
                titles = [r.get("title", "").strip() for r in searchResults if r.get("title")]
                if snippets:
                    tipsResult["summary"] = f"DuckDuckGo Insights: {snippets[0][:180]}..."
                    tipsResult["actionableTips"] = [
                        (s.replace("\n", " ")[:117] + "...") if len(s.replace("\n", " ")) > 120 else s.replace("\n", " ")
                        for s in snippets[:3]
                    ]
                    if len(snippets) > 1:
                        tipsResult["bestPractices"] = [
                            f"Key focus: {titles[1]}" if len(titles) > 1 else snippets[1][:100],
                            snippets[1][:110] + "...",
                        ]
                    if len(snippets) > 2:
                        tipsResult["commonMistake"] = f"Watch out for: {snippets[2][:130]}..."
        except Exception as error:
            writeToLog("WARNING", f"DuckDuckGo search failed or offline: {error}")

    try:
        dbWorker.submit(db.saveWebResearch, taskId, tipsResult)
        sendToElectron("research-complete", {"taskId": taskId, "tips": tipsResult})
    except Exception as error:
        writeToLog("ERROR", f"Failed to save research results: {error}")


def playAccountabilityBeeps(sessionId, stopEvent):
    while not stopEvent.is_set() and sessionId == focusSessionId:
        sleepSeconds = random.randint(720, 1800)
        if stopEvent.wait(timeout=sleepSeconds):
            return
        if sessionId != focusSessionId:
            return
        if _ensureWin32():
            try:
                winsound.Beep(800, 200)
            except Exception as error:
                writeToLog("WARNING", f"Beep playback failed: {error}")


def _flushBatch(batchLogs, taskId, onDelta, offDelta):
    if not batchLogs:
        return
    try:
        dbWorker.submit(db.logTimeSpentBatch, list(batchLogs))
        invalidateAnalyticsCache()
        sendToElectron("focus-tick", {
            "taskId": taskId,
            "onTaskSecondsDelta": onDelta,
            "offTaskSecondsDelta": offDelta,
        })
    except Exception as dbErr:
        writeToLog("ERROR", f"Error flushing batch logs: {dbErr}")


def monitorFocusLoop(sessionId, stopEvent, taskSnapshot):
    """
    Event-driven focus monitor loop:
    - Uses stopEvent.wait(checkInterval) for instant cancellation (no duplicate loops).
    - Emits monitor-update ONLY on (appName, isOnTask) state change.
    - Rate-limits focus-intervention to on->off transition + max once per 60s.
    - Flushes time_logs every 15s (and on stop) and emits coalesced focus-tick.
    """
    writeToLog("INFO", f"Focus monitor started (session={sessionId}, task={taskSnapshot['id']}).")

    batchLogs = []
    onDelta = 0
    offDelta = 0
    lastFlushTime = time.time()
    batchInterval = 15.0

    lastAppName = None
    lastIsOnTask = None
    lastInterventionTime = 0.0

    targetApps = [a.strip().lower() for a in (taskSnapshot.get("target_apps") or "").split(",") if a.strip()]

    while not stopEvent.is_set() and sessionId == focusSessionId:
        try:
            checkInterval = max(1.0, min(10.0, float(cachedCheckInterval)))
            appName, windowTitle = getActiveWindowDetails()

            if appName:
                isOnTask = 1 if (not targetApps or appName in targetApps) else 0
                dur = int(round(checkInterval))

                batchLogs.append({
                    "task_id": taskSnapshot["id"],
                    "duration_seconds": dur,
                    "is_on_task": isOnTask,
                    "app_name": appName,
                    "window_title": windowTitle,
                })
                if isOnTask == 1:
                    onDelta += dur
                else:
                    offDelta += dur

                now = time.time()

                # Emit monitor-update only when app or focus state changed
                if appName != lastAppName or isOnTask != lastIsOnTask:
                    sendToElectron("monitor-update", {
                        "taskId": taskSnapshot["id"],
                        "appName": appName,
                        "windowTitle": windowTitle,
                        "isOnTask": isOnTask == 1,
                        "interval": dur,
                        "focusModeType": cachedFocusModeType,
                    })

                # Rate-limit focus-intervention: immediate on on->off transition, then max 1 per 60s
                if isOnTask == 0:
                    transitionedOff = lastIsOnTask != 0
                    if transitionedOff or (now - lastInterventionTime >= 60.0):
                        lastInterventionTime = now
                        sendToElectron("focus-intervention", {
                            "mode": cachedFocusModeType,
                            "appName": appName,
                            "windowTitle": windowTitle,
                            "taskId": taskSnapshot["id"],
                            "taskTitle": taskSnapshot.get("title", ""),
                        })

                lastAppName = appName
                lastIsOnTask = isOnTask

                # Time-based 15s batch flush
                if now - lastFlushTime >= batchInterval:
                    _flushBatch(batchLogs, taskSnapshot["id"], onDelta, offDelta)
                    batchLogs.clear()
                    onDelta = 0
                    offDelta = 0
                    lastFlushTime = now
        except Exception as error:
            writeToLog("ERROR", f"Exception in monitorFocusLoop: {error}")
            checkInterval = 3.0

        if stopEvent.wait(timeout=checkInterval):
            break

    # Final flush on stop / shutdown
    if batchLogs:
        _flushBatch(batchLogs, taskSnapshot["id"], onDelta, offDelta)
        batchLogs.clear()


def stopCurrentFocus(emitEvent=True):
    global activeTask, focusSessionId, monitorThread
    with _focusLock:
        focusSessionId += 1
        focusStopEvent.set()
        prevThread = monitorThread
        activeTask = None
        monitorThread = None

    if prevThread and prevThread.is_alive() and prevThread is not threading.current_thread():
        prevThread.join(timeout=2.0)

    if emitEvent:
        sendToElectron("focus-stopped", {"status": "success"})


def heartbeatThread():
    """Emits heartbeat every 15s, skipped if any other stdout message went out recently."""
    while True:
        time.sleep(15)
        try:
            if time.time() - _lastStdoutTime >= 14.5:
                sendToElectron("heartbeat", {
                    "status": "alive",
                    "timestamp": time.time(),
                    "focusActive": not focusStopEvent.is_set(),
                    "activeTaskId": activeTask["id"] if activeTask else None,
                })
        except Exception:
            pass


def deadlineReminderThread():
    """Checks upcoming deadlines within 60m (SQL-filtered) and deduplicates notifications."""
    lastRandomNudge = time.time()
    nextNudgeInterval = random.randint(1200, 2400)

    while True:
        time.sleep(45)
        try:
            if dbWorker is None:
                continue
            upcoming = dbWorker.submit(db.getUpcomingDeadlines, 60)
            now = datetime.now()
            for t in upcoming:
                dl_str = t.get("deadline")
                if not dl_str:
                    continue
                try:
                    dl_dt = datetime.fromisoformat(dl_str.replace("Z", ""))
                    diff_mins = int((dl_dt - now).total_seconds() / 60)
                    if diff_mins <= 60:
                        bucket = "overdue" if diff_mins < 0 else "15m" if diff_mins <= 15 else "60m"
                        key = (t["id"], bucket)
                        if key not in _notifiedDeadlines:
                            _notifiedDeadlines.add(key)
                            sendToElectron("deadline-reminder", {
                                "taskId": t["id"],
                                "title": t["title"],
                                "deadline": dl_str,
                                "minutesLeft": diff_mins,
                                "isOverdue": diff_mins < 0,
                            })
                except Exception:
                    pass

            now_time = time.time()
            if not focusStopEvent.is_set() and activeTask and (now_time - lastRandomNudge > nextNudgeInterval):
                lastRandomNudge = now_time
                nextNudgeInterval = random.randint(1200, 2400)
                sendToElectron("deadline-reminder", {
                    "taskId": activeTask["id"],
                    "title": activeTask["title"],
                    "deadline": None,
                    "minutesLeft": None,
                    "isRandomNudge": True,
                    "nudgeMessage": f"Keep going! Focus session on '{activeTask['title']}' is active.",
                })
                if _ensureWin32():
                    try:
                        winsound.Beep(900, 150)
                    except Exception:
                        pass
        except Exception as err:
            writeToLog("WARNING", f"Deadline thread error: {err}")


def _deferredDailyPrune():
    """Runs pruneOldLogs once per day, 10s after startup (off critical path)."""
    time.sleep(10)
    try:
        if dbWorker is None:
            return
        todayStr = datetime.now().strftime("%Y-%m-%d")
        settingsMap = dbWorker.submit(db.getSettings)
        if settingsMap.get("lastPruneDate") == todayStr:
            return
        try:
            retentionDays = int(settingsMap.get("retentionDays", 90))
        except (ValueError, TypeError):
            retentionDays = 90
        dbWorker.submit(db.pruneOldLogs, retentionDays)
        dbWorker.submit(db.saveSetting, "lastPruneDate", todayStr)
        writeToLog("INFO", f"Daily prune completed (retention={retentionDays}d).")
    except Exception as err:
        writeToLog("WARNING", f"Deferred prune failed: {err}")


def initializeBackend(dbPath, logPath):
    global dbFilePath, logFilePath, dbWorker
    global cachedCheckInterval, cachedFocusModeType, cachedResearchEnabled

    dbFilePath = dbPath
    logFilePath = logPath

    if dbWorker is not None:
        dbWorker.close()
    dbWorker = DBWorker(dbFilePath)

    t0 = time.perf_counter()
    dbWorker.submit(db.createTables)
    settingsMap = dbWorker.submit(db.getSettings)
    tasksPage = dbWorker.submit(db.getTaskList, 100, 0)
    ms = (time.perf_counter() - t0) * 1000.0

    try:
        cachedCheckInterval = max(1.0, min(10.0, float(settingsMap.get("checkInterval", 3.0))))
    except (ValueError, TypeError):
        cachedCheckInterval = 3.0
    cachedFocusModeType = settingsMap.get("focusModeType", "advisory")
    cachedResearchEnabled = settingsMap.get("researchEnabled", "true").lower() == "true"

    writeToLog("PERF", f"initializeBackend {ms:.1f}ms (tasks={tasksPage['total']})")
    sendToElectron("backend-ready", {"status": "success"})
    sendToElectron("paths-initialized", {"status": "success"})
    sendToElectron("paths-initialized-from-python", {"status": "success"})
    sendToElectron("bootstrap", {"tasksPage": tasksPage, "settings": settingsMap})

    threading.Thread(target=_deferredDailyPrune, daemon=True).start()


ALLOWED_ACTIONS = {
    "setPaths", "getBootstrap", "getAllTasks", "getTaskList", "getTask",
    "createTask", "editTask", "completeTask", "deleteTask",
    "batchCompleteTasks", "batchDeleteTasks", "startFocus", "stopFocus",
    "saveSetting", "getSettings", "getAnalytics", "getResearch",
    "getTaskTimeBreakdown", "exportLogs", "exportSettingsFile", "backupDatabaseFile", "logEntry",
}


def handleIncomingActions():
    global activeTask, focusSessionId, focusStopEvent, monitorThread, soundThread
    global cachedCheckInterval, cachedFocusModeType, cachedResearchEnabled

    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue

        try:
            message = json.loads(line)
            if not isinstance(message, dict):
                continue

            action = message.get("action")
            payload = message.get("payload", {})
            if not isinstance(action, str) or action not in ALLOWED_ACTIONS:
                writeToLog("WARNING", f"Blocked unknown action: {action}")
                continue
            if not isinstance(payload, dict):
                payload = {}

            if action == "setPaths":
                newDb = payload.get("dbPath", dbFilePath)
                newLog = payload.get("logPath", logFilePath)
                if newDb != dbFilePath or dbWorker is None:
                    initializeBackend(newDb, newLog)
                else:
                    sendToElectron("backend-ready", {"status": "success"})

            elif action == "getBootstrap":
                t0 = time.perf_counter()
                tasksPage = dbWorker.submit(db.getTaskList, int(payload.get("limit", 100)), 0)
                settingsMap = dbWorker.submit(db.getSettings)
                writeToLog("PERF", f"getBootstrap {(time.perf_counter() - t0) * 1000:.1f}ms")
                sendToElectron("bootstrap", {"tasksPage": tasksPage, "settings": settingsMap})

            elif action == "getTaskList":
                t0 = time.perf_counter()
                limit = int(payload.get("limit", 100))
                offset = int(payload.get("offset", 0))
                tasksPage = dbWorker.submit(db.getTaskList, limit, offset)
                writeToLog("PERF", f"getTaskList(offset={offset}) {(time.perf_counter() - t0) * 1000:.1f}ms")
                sendToElectron("tasks-page", tasksPage)

            elif action == "getTask":
                taskId = int(payload.get("taskId"))
                task = dbWorker.submit(db.getTaskById, taskId, True)
                if task:
                    sendToElectron("task-detail", {"task": task})

            elif action == "getAllTasks":
                t0 = time.perf_counter()
                tasksList = dbWorker.submit(db.getAllTasks)
                writeToLog("PERF", f"getAllTasks {(time.perf_counter() - t0) * 1000:.1f}ms")
                sendToElectron("tasks-list", tasksList)

            elif action == "createTask":
                rawTitle = payload.get("title", "")
                if not rawTitle or not rawTitle.strip():
                    continue
                cleanTitle = rawTitle.strip()
                taskId = dbWorker.submit(
                    db.createNewTask,
                    title=cleanTitle,
                    description=payload.get("description", ""),
                    notes=payload.get("notes", ""),
                    priority=payload.get("priority", "Medium"),
                    tags=payload.get("tags", "[]"),
                    taskType=payload.get("taskType", "One-Time"),
                    intervalDays=int(payload.get("intervalDays", 1)),
                    targetApps=payload.get("targetApps", ""),
                    color=payload.get("color"),
                    deadline=payload.get("deadline"),
                )
                invalidateAnalyticsCache()
                createdTask = dbWorker.submit(db.getTaskById, taskId, False)
                sendToElectron("task-created", {"taskId": taskId, "title": cleanTitle})
                if createdTask:
                    sendToElectron("task-upserted", {"task": createdTask})
                if cachedResearchEnabled:
                    threading.Thread(
                        target=performWebResearch,
                        args=(taskId, cleanTitle, payload.get("description", "")),
                        daemon=True,
                    ).start()

            elif action == "editTask":
                taskId = int(payload.get("taskId"))
                updates = payload.get("updates", {})
                if updates:
                    dbWorker.submit(db.updateTask, taskId, **updates)
                    invalidateAnalyticsCache()
                # Fetch full details so an open Task Details view preserves edited notes/description
                fullTask = dbWorker.submit(db.getTaskById, taskId, True)
                slimTask = (
                    {k: v for k, v in fullTask.items() if k not in ("description", "notes")}
                    if fullTask
                    else None
                )
                if activeTask and activeTask["id"] == taskId and slimTask:
                    activeTask = slimTask
                if slimTask:
                    sendToElectron("task-upserted", {"task": slimTask})
                if fullTask:
                    sendToElectron("task-detail", {"task": fullTask})

            elif action == "completeTask":
                taskId = int(payload.get("taskId"))
                completedAt = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                dbWorker.submit(db.updateTask, taskId, is_completed=1, completed_at=completedAt)
                invalidateAnalyticsCache()
                if activeTask and activeTask["id"] == taskId:
                    stopCurrentFocus(emitEvent=True)
                sendToElectron("tasks-removed", {"ids": [taskId]})

            elif action == "deleteTask":
                taskId = int(payload.get("taskId"))
                dbWorker.submit(db.deleteTask, taskId)
                invalidateAnalyticsCache()
                if activeTask and activeTask["id"] == taskId:
                    stopCurrentFocus(emitEvent=True)
                sendToElectron("tasks-removed", {"ids": [taskId]})

            elif action == "batchCompleteTasks":
                taskIds = [int(tid) for tid in payload.get("taskIds", [])]
                if taskIds:
                    dbWorker.submit(db.batchCompleteTasks, taskIds)
                    invalidateAnalyticsCache()
                    if activeTask and activeTask["id"] in taskIds:
                        stopCurrentFocus(emitEvent=True)
                    sendToElectron("tasks-removed", {"ids": taskIds})

            elif action == "batchDeleteTasks":
                taskIds = [int(tid) for tid in payload.get("taskIds", [])]
                if taskIds:
                    dbWorker.submit(db.batchDeleteTasks, taskIds)
                    invalidateAnalyticsCache()
                    if activeTask and activeTask["id"] in taskIds:
                        stopCurrentFocus(emitEvent=True)
                    sendToElectron("tasks-removed", {"ids": taskIds})

            elif action == "startFocus":
                taskId = int(payload.get("taskId"))
                targetTask = dbWorker.submit(db.getTaskById, taskId, False)
                if targetTask:
                    stopCurrentFocus(emitEvent=False)
                    with _focusLock:
                        focusSessionId += 1
                        mySession = focusSessionId
                        focusStopEvent = threading.Event()
                        activeTask = targetTask
                        monitorThread = threading.Thread(
                            target=monitorFocusLoop,
                            args=(mySession, focusStopEvent, dict(targetTask)),
                            daemon=True,
                        )
                        soundThread = threading.Thread(
                            target=playAccountabilityBeeps,
                            args=(mySession, focusStopEvent),
                            daemon=True,
                        )
                        monitorThread.start()
                        soundThread.start()
                    sendToElectron("focus-started", {"taskId": taskId, "task": targetTask})

            elif action == "stopFocus":
                stopCurrentFocus(emitEvent=True)

            elif action == "saveSetting":
                key = str(payload.get("key"))
                val = str(payload.get("value"))
                dbWorker.submit(db.saveSetting, key, val)
                if key == "checkInterval":
                    try:
                        cachedCheckInterval = max(1.0, min(10.0, float(val)))
                    except (ValueError, TypeError):
                        pass
                elif key == "focusModeType":
                    cachedFocusModeType = val
                elif key == "researchEnabled":
                    cachedResearchEnabled = val.lower() == "true"
                settingsMap = dbWorker.submit(db.getSettings)
                sendToElectron("settings-map", settingsMap)

            elif action == "getSettings":
                settingsMap = dbWorker.submit(db.getSettings)
                sendToElectron("settings-map", settingsMap)

            elif action == "getAnalytics":
                dayRange = int(payload.get("dayRange", 7))
                with _analyticsCacheLock:
                    cached = _analyticsCache.get(dayRange)
                if cached is not None:
                    sendToElectron("analytics-data", cached)
                else:
                    t0 = time.perf_counter()
                    analytics = dbWorker.submit(db.getAnalytics, dayRange)
                    insights = dbWorker.submit(db.getDailyInsights)
                    analytics["insights"] = insights
                    writeToLog("PERF", f"getAnalytics({dayRange}d) {(time.perf_counter() - t0) * 1000:.1f}ms")
                    with _analyticsCacheLock:
                        _analyticsCache[dayRange] = analytics
                    sendToElectron("analytics-data", analytics)

            elif action == "getResearch":
                taskId = int(payload.get("taskId"))
                tips = dbWorker.submit(db.getWebResearch, taskId)
                if tips:
                    sendToElectron("research-complete", {"taskId": taskId, "tips": tips})

            elif action == "getTaskTimeBreakdown":
                taskId = int(payload.get("taskId"))
                breakdown = dbWorker.submit(db.getTaskTimeBreakdown, taskId)
                sendToElectron("task-time-breakdown", breakdown)

            elif action == "exportLogs":
                desktopPath = os.path.join(os.path.expanduser("~"), "Desktop")
                csvFilePath = os.path.join(desktopPath, "orbit_focus_logs.csv")
                try:
                    dbWorker.submit(db.exportLogsToCSV, csvFilePath)
                except Exception as error:
                    writeToLog("ERROR", f"Failed to export focus logs: {error}")

            elif action == "backupDatabaseFile":
                filePath = payload.get("filePath")
                try:
                    result = dbWorker.submit(db.backupDatabase, filePath)
                    sendToElectron("database-backed-up", result)
                except Exception as error:
                    writeToLog("ERROR", f"Failed to back up database: {error}")
                    sendToElectron("database-backed-up", {"success": False, "error": str(error)})

            elif action == "exportSettingsFile":
                filePath = payload.get("filePath")
                settingsMap = dbWorker.submit(db.getSettings)
                try:
                    with open(filePath, "w", encoding="utf-8") as f:
                        json.dump(settingsMap, f, indent=2)
                    sendToElectron("settings-exported", {"success": True})
                except Exception as error:
                    sendToElectron("settings-exported", {"success": False, "error": str(error)})

            elif action == "logEntry":
                level = payload.get("level", "INFO")
                msg = payload.get("message", "")
                timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                try:
                    with open(logFilePath, "a", encoding="utf-8") as lf:
                        lf.write(f"[{timestamp}] [{level}] {msg}\n")
                except Exception:
                    pass

        except Exception as error:
            writeToLog("ERROR", f"Exception handling stdin message: {error}")
            traceback.print_exc(file=sys.stderr)


def _shutdown():
    stopCurrentFocus(emitEvent=False)
    if dbWorker is not None:
        dbWorker.close()


atexit.register(_shutdown)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="OrbitCore Python Monitor")
    parser.add_argument("--db", dest="db_path", default=None)
    parser.add_argument("--log", dest="log_path", default=None)
    args, _ = parser.parse_known_args()

    resolvedDb = os.environ.get("ORBIT_DB_PATH") or args.db_path or dbFilePath
    resolvedLog = args.log_path or logFilePath

    initializeBackend(resolvedDb, resolvedLog)

    threading.Thread(target=heartbeatThread, daemon=True).start()
    threading.Thread(target=deadlineReminderThread, daemon=True).start()

    try:
        handleIncomingActions()
    except KeyboardInterrupt:
        pass
    finally:
        _shutdown()
