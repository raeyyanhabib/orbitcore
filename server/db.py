# server/db.py
# SQLite Database Wrapper for Orbit Task Tracker
# Coordinates connection setup, schema creations, and SQL CRUD operations.

import os
import sqlite3
import json
from datetime import datetime, timedelta

EDITABLE_TASK_FIELDS = frozenset({
    "title",
    "description",
    "notes",
    "priority",
    "tags",
    "type",
    "interval_days",
    "target_apps",
    "color",
    "deadline",
    "is_completed",
    "completed_at",
})


def getDatabaseConnection(dbPath="orbit_tracker.db"):
    """
    Initializes and returns a SQLite database connection with WAL mode and performance PRAGMAs.
    """
    dbDir = os.path.dirname(os.path.abspath(dbPath))
    if dbDir and not os.path.exists(dbDir):
        os.makedirs(dbDir, exist_ok=True)

    connection = sqlite3.connect(dbPath, timeout=15.0)
    connection.execute("PRAGMA journal_mode=WAL;")
    connection.execute("PRAGMA synchronous=NORMAL;")
    connection.execute("PRAGMA temp_store=MEMORY;")
    connection.execute("PRAGMA cache_size=-8000;")
    connection.execute("PRAGMA foreign_keys=ON;")
    connection.row_factory = sqlite3.Row
    return connection


def createTables(connection):
    """
    Initializes all database tables, performance indexes, and schema version stamp.
    Safe to call on every startup — all statements use IF NOT EXISTS guards.
    """
    cursor = connection.cursor()

    # Tasks: core goal/mission records
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT,
            notes TEXT,
            priority TEXT CHECK(priority IN ('High', 'Medium', 'Low')) DEFAULT 'Medium',
            tags TEXT,              -- JSON array string: '["coding", "study"]'
            type TEXT CHECK(type IN ('One-Time', 'Daily', 'Recurring')) DEFAULT 'One-Time',
            interval_days INTEGER DEFAULT 1,
            target_apps TEXT,       -- Comma-separated process names: "code.exe,chrome.exe"
            color TEXT,             -- Hex color: "#FF0000"
            deadline DATETIME,
            is_completed INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            completed_at DATETIME
        );
    """)

    # Time Logs: per-tick active window focus metrics (batched every 5 ticks or 15s)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS time_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            task_id INTEGER,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            duration_seconds INTEGER NOT NULL,
            is_on_task INTEGER CHECK(is_on_task IN (0, 1)),
            app_name TEXT,
            window_title TEXT,
            FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
        );
    """)

    # Web Research Cache: DuckDuckGo result payloads keyed by task_id
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS web_research (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            task_id INTEGER UNIQUE,
            tips TEXT,              -- JSON-encoded tips object
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
        );
    """)

    # Settings: flat key-value config store
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
    """)

    # Daily Focus Rollup: fast aggregated analytics without scanning time_logs
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS daily_focus (
            day TEXT NOT NULL,
            task_id INTEGER NOT NULL,
            on_sec INTEGER NOT NULL DEFAULT 0,
            off_sec INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (day, task_id),
            FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
        );
    """)

    # Performance indexes for fast dashboard queries and analytics aggregation
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_time_logs_task_id ON time_logs(task_id);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_time_logs_timestamp ON time_logs(timestamp);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_time_logs_task_ts ON time_logs(task_id, timestamp);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_tasks_is_completed ON tasks(is_completed);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks(created_at);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON tasks(deadline) WHERE is_completed = 0;")

    # Versioned schema migrations
    currentVersion = cursor.execute("PRAGMA user_version;").fetchone()[0]
    if currentVersion < 1:
        cursor.execute("PRAGMA user_version = 1;")
        currentVersion = 1

    if currentVersion < 2:
        # Clean up any CSS variable strings stored as task colors (Three.js requires hex)
        cursor.execute("UPDATE tasks SET color = NULL WHERE color LIKE 'var(%';")

        # Backfill daily_focus rollup from existing time_logs
        cursor.execute("""
            INSERT INTO daily_focus (day, task_id, on_sec, off_sec)
            SELECT DATE(timestamp) AS day,
                   task_id,
                   SUM(CASE WHEN is_on_task = 1 THEN duration_seconds ELSE 0 END),
                   SUM(CASE WHEN is_on_task = 0 THEN duration_seconds ELSE 0 END)
            FROM time_logs
            WHERE task_id IS NOT NULL
            GROUP BY DATE(timestamp), task_id
            ON CONFLICT(day, task_id) DO UPDATE SET
                on_sec = excluded.on_sec,
                off_sec = excluded.off_sec;
        """)
        cursor.execute("PRAGMA user_version = 2;")

    connection.commit()

def pruneOldLogs(connection, retentionDays=90):
    """
    Deletes focus tracking time_logs rows that exceed the configured data retention limit.
    Enforces configurable retention periods (7–365 days, defaulting to 90).
    Uses an explicit transaction context for WAL compatibility and performance.
    """
    try:
        retentionDays = int(retentionDays)
    except (ValueError, TypeError):
        retentionDays = 90

    # Clamp retention between 7 and 365 days to prevent accidental mass deletion or unbounded growth
    retentionDays = max(7, min(365, retentionDays))

    with connection:
        connection.execute(
            "DELETE FROM time_logs WHERE timestamp < datetime('now', ?)",
            (f"-{retentionDays} days",)
        )


def exportLogsToCSV(connection, csvFilePath):
    """
    Queries all recorded focus tracking logs and writes them to a spreadsheet-compatible CSV file.
    """
    # Create cursor to perform join query
    cursor = connection.cursor()

    # Query time_logs joined with tasks to include task titles alongside processes.
    cursor.execute("""
        SELECT l.id, l.timestamp, l.duration_seconds, l.is_on_task, l.app_name, l.window_title, t.title AS task_title
        FROM time_logs l
        LEFT JOIN tasks t ON l.task_id = t.id
        ORDER BY l.timestamp DESC
    """)

    # Retrieve all matched records
    rows = cursor.fetchall()

    # Import standard CSV module for clean output serialization
    import csv

    # Open target file path in write mode with UTF-8 encoding
    with open(csvFilePath, "w", newline="", encoding="utf-8") as csvFile:
        # Create CSV writer instance
        writer = csv.writer(csvFile)
        
        # Write column headings first
        writer.writerow(["Log ID", "Timestamp", "Duration (Seconds)", "Is On Task", "App Name", "Window Title", "Task Title"])
        
        # Iterate and write each database row into the CSV file
        for row in rows:
            writer.writerow([
                row["id"],
                row["timestamp"],
                row["duration_seconds"],
                row["is_on_task"],
                row["app_name"],
                row["window_title"],
                row["task_title"]
            ])


def createNewTask(connection, title, description="", notes="", priority="Medium", tags="[]", taskType="One-Time", intervalDays=1, targetApps="", color=None, deadline=None, due_date=None):
    """
    Performs server-side title validation and inserts a new task row into SQLite.
    """
    if not deadline and due_date:
        deadline = due_date

    # Ensure task title contains non-whitespace text before persisting.
    if not title or not title.strip():
        # Raise value error to prevent invalid empty task insertions.
        raise ValueError("Task title is required and cannot be empty.")

    # Create cursor for task insertion transaction
    cursor = connection.cursor()
    
    # Resolve default color values based on priorities if not specified
    if not color:
        if priority == "High":
            color = "#FF0000" # Red
        elif priority == "Medium":
            color = "#FFA500" # Orange
        else:
            color = "#FFFF00" # Yellow

    # Execute parameterized INSERT statement to prevent SQL injection.
    cursor.execute("""
        INSERT INTO tasks (
            title, description, notes, priority, tags, type, interval_days, target_apps, color, deadline, is_completed
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    """, (title, description, notes, priority, tags, taskType, intervalDays, targetApps, color, deadline))
    
    # Commit insertion changes to SQLite
    connection.commit()
    
    # Return auto-incremented primary key value of the new task row
    return cursor.lastrowid


def getUpcomingDeadlines(connection, minutesAhead=60):
    """
    Returns non-completed tasks whose deadlines fall within the specified minutes window or are overdue.
    """
    cursor = connection.cursor()
    cutoff = (datetime.now() + timedelta(minutes=int(minutesAhead))).strftime("%Y-%m-%dT%H:%M")
    cursor.execute("""
        SELECT id, title, deadline
        FROM tasks
        WHERE is_completed = 0
          AND deadline IS NOT NULL
          AND deadline != ''
          AND REPLACE(deadline, ' ', 'T') <= ?
    """, (cutoff,))
    rows = cursor.fetchall()
    return [dict(r) for r in rows]


def getTaskTimeBreakdown(connection, taskId):
    """
    Aggregates total time logs (on-task vs off-task) for a single specific task.
    """
    cursor = connection.cursor()
    cursor.execute("""
        SELECT 
            SUM(CASE WHEN is_on_task = 1 THEN duration_seconds ELSE 0 END) as on_task_seconds,
            SUM(CASE WHEN is_on_task = 0 THEN duration_seconds ELSE 0 END) as off_task_seconds
        FROM time_logs
        WHERE task_id = ?
    """, (taskId,))
    row = cursor.fetchone()
    return {
        "taskId": taskId,
        "onTaskSeconds": (row["on_task_seconds"] or 0) if row else 0,
        "offTaskSeconds": (row["off_task_seconds"] or 0) if row else 0
    }


def getAllTasks(connection, limit=500):
    """
    Queries and returns active tasks (slim projection for list & Orbit rendering).
    """
    cursor = connection.cursor()
    cursor.execute("""
        SELECT id, title, priority, type, deadline, is_completed, created_at, 
               target_apps, color, tags
        FROM tasks 
        WHERE is_completed = 0
        ORDER BY created_at DESC
        LIMIT ?
    """, (limit,))
    
    rows = cursor.fetchall()
    return [dict(row) for row in rows]


def getTaskList(connection, limit=100, offset=0):
    """
    Paginated slim task list for the Today view.
    """
    cursor = connection.cursor()
    total = cursor.execute("SELECT COUNT(*) FROM tasks WHERE is_completed = 0").fetchone()[0]
    cursor.execute("""
        SELECT id, title, priority, type, deadline, is_completed, created_at,
               target_apps, color, tags
        FROM tasks
        WHERE is_completed = 0
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
    """, (int(limit), int(offset)))
    items = [dict(row) for row in cursor.fetchall()]
    return {"items": items, "total": total, "offset": int(offset)}


def getTaskById(connection, taskId, includeDetails=True):
    """
    Fetches a single task by ID (full or slim projection).
    """
    cursor = connection.cursor()
    cols = (
        "id, title, priority, type, deadline, is_completed, created_at, target_apps, color, tags, description, notes"
        if includeDetails
        else "id, title, priority, type, deadline, is_completed, created_at, target_apps, color, tags"
    )
    cursor.execute(f"SELECT {cols} FROM tasks WHERE id = ?", (int(taskId),))
    row = cursor.fetchone()
    return dict(row) if row else None


def updateTask(connection, taskId, **fields):
    """
    Updates whitelisted task columns in SQLite safely.
    """
    safeFields = {k: v for k, v in fields.items() if k in EDITABLE_TASK_FIELDS}
    if not safeFields:
        return
        
    setClause = ", ".join([f"{key} = ?" for key in safeFields.keys()])
    values = list(safeFields.values())
    values.append(int(taskId))
    
    with connection:
        connection.execute(f"UPDATE tasks SET {setClause} WHERE id = ?", values)


def deleteTask(connection, taskId):
    """
    Deletes a task by ID. Cascades automatically delete related logs and research cache.
    """
    with connection:
        connection.execute("DELETE FROM tasks WHERE id = ?", (int(taskId),))


def batchCompleteTasks(connection, taskIds):
    """
    Marks multiple tasks as completed in a single atomic SQLite transaction.
    """
    if not taskIds:
        return
    completedAt = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    sanitizedIds = [int(tid) for tid in taskIds]
    placeholders = ",".join("?" for _ in sanitizedIds)
    with connection:
        connection.execute(
            f"UPDATE tasks SET is_completed = 1, completed_at = ? WHERE id IN ({placeholders})",
            [completedAt] + sanitizedIds
        )


def batchDeleteTasks(connection, taskIds):
    """
    Deletes multiple tasks by ID in a single atomic transaction.
    Cascades automatically clean up foreign keys in time_logs and web_research.
    """
    if not taskIds:
        return
    sanitizedIds = [int(tid) for tid in taskIds]
    placeholders = ",".join("?" for _ in sanitizedIds)
    with connection:
        connection.execute(f"DELETE FROM tasks WHERE id IN ({placeholders})", sanitizedIds)


def logTimeSpent(connection, taskId, durationSeconds, isOnTask, appName, windowTitle):
    """
    Logs active app window checking statistics to the time_logs database.
    """
    cursor = connection.cursor()
    with connection:
        cursor.execute("""
            INSERT INTO time_logs (task_id, duration_seconds, is_on_task, app_name, window_title)
            VALUES (?, ?, ?, ?, ?)
        """, (taskId, durationSeconds, isOnTask, appName, windowTitle))
    return cursor.lastrowid


def logTimeSpentBatch(connection, logs):
    """
    Logs multiple active app window checks to time_logs and upserts daily_focus rollup
    in a single atomic transaction.
    """
    if not logs:
        return

    today_str = datetime.now().strftime("%Y-%m-%d")
    rollup = {}
    for entry in logs:
        tid = entry.get("task_id")
        if tid is None:
            continue
        dur = int(entry.get("duration_seconds", 0))
        on_s = dur if entry.get("is_on_task") == 1 else 0
        off_s = dur if entry.get("is_on_task") == 0 else 0
        key = (today_str, int(tid))
        prev_on, prev_off = rollup.get(key, (0, 0))
        rollup[key] = (prev_on + on_s, prev_off + off_s)

    with connection:
        connection.executemany("""
            INSERT INTO time_logs (task_id, duration_seconds, is_on_task, app_name, window_title)
            VALUES (:task_id, :duration_seconds, :is_on_task, :app_name, :window_title)
        """, logs)
        if rollup:
            connection.executemany("""
                INSERT INTO daily_focus (day, task_id, on_sec, off_sec)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(day, task_id) DO UPDATE SET
                    on_sec = on_sec + excluded.on_sec,
                    off_sec = off_sec + excluded.off_sec
            """, [(day, tid, on_s, off_s) for (day, tid), (on_s, off_s) in rollup.items()])


def saveWebResearch(connection, taskId, tips):
    """
    Saves or replaces DuckDuckGo search queries in the cache database.
    """
    cursor = connection.cursor()
    
    # Convert tips list/dictionary into JSON string
    tipsJson = json.dumps(tips)
    
    cursor.execute("""
        INSERT OR REPLACE INTO web_research (task_id, tips, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
    """, (taskId, tipsJson))
    connection.commit()


def getWebResearch(connection, taskId):
    """
    Retrieves web research tips for a specific task. Returns None if cache is empty.
    """
    cursor = connection.cursor()
    cursor.execute("SELECT tips FROM web_research WHERE task_id = ?", (taskId,))
    row = cursor.fetchone()
    
    if row:
        return json.loads(row["tips"])
    return None


def getSettings(connection):
    """
    Fetches all application configurations as a clean dictionary.
    """
    cursor = connection.cursor()
    cursor.execute("SELECT key, value FROM settings")
    rows = cursor.fetchall()
    
    settingsMap = {}
    for row in rows:
        settingsMap[row["key"]] = row["value"]
        
    return settingsMap


def saveSetting(connection, key, value):
    """
    Saves or updates a settings key-value pair.
    """
    cursor = connection.cursor()
    cursor.execute("""
        INSERT OR REPLACE INTO settings (key, value)
        VALUES (?, ?)
    """, (key, str(value)))
    connection.commit()


def getAnalytics(connection, dayRange=7):
    """
    Aggregates focus metrics from daily_focus rollup table (fast O(days * tasks) scans)
    and includes accurate totalTasks/completedTasks counts.
    """
    cursor = connection.cursor()
    dayRange = max(1, min(365, int(dayRange)))
    todayDate = datetime.now().date()
    startDateStr = (todayDate - timedelta(days=dayRange)).strftime("%Y-%m-%d")

    # 1. On-task vs off-task ratio
    cursor.execute("""
        SELECT COALESCE(SUM(on_sec), 0) AS on_task_seconds,
               COALESCE(SUM(off_sec), 0) AS off_task_seconds
        FROM daily_focus
        WHERE day >= ?
    """, (startDateStr,))
    ratioRow = cursor.fetchone()
    onTaskSeconds = ratioRow["on_task_seconds"] or 0
    offTaskSeconds = ratioRow["off_task_seconds"] or 0

    # 2. Top 5 tasks by time spent
    cursor.execute("""
        SELECT t.title, SUM(d.on_sec + d.off_sec) AS total_seconds
        FROM daily_focus d
        JOIN tasks t ON d.task_id = t.id
        WHERE d.day >= ?
        GROUP BY d.task_id
        ORDER BY total_seconds DESC
        LIMIT 5
    """, (startDateStr,))
    taskTimeData = [
        {"title": row["title"][:20], "hours": round(row["total_seconds"] / 3600, 1)}
        for row in cursor.fetchall()
    ]

    # 3. Productivity streak (bounded to last 400 days)
    streakStart = (todayDate - timedelta(days=400)).strftime("%Y-%m-%d")
    cursor.execute("""
        SELECT day AS work_date
        FROM daily_focus
        WHERE day >= ?
        GROUP BY day
        HAVING SUM(on_sec) > 3600
        ORDER BY day DESC
    """, (streakStart,))
    productiveDays = [row["work_date"] for row in cursor.fetchall()]
    streak = 0
    for i, day_str in enumerate(productiveDays):
        day_date = datetime.strptime(day_str, "%Y-%m-%d").date()
        expected_date = todayDate - timedelta(days=i)
        if day_date == expected_date:
            streak += 1
        else:
            break

    # 4. 30-day heatmap from daily_focus
    heatStart = (todayDate - timedelta(days=29)).strftime("%Y-%m-%d")
    cursor.execute("""
        SELECT day AS work_date, SUM(on_sec) / 3600.0 AS hours_worked
        FROM daily_focus
        WHERE day >= ?
        GROUP BY day
    """, (heatStart,))
    workMap = {row["work_date"]: row["hours_worked"] for row in cursor.fetchall()}

    heatMapList = []
    for i in range(29, -1, -1):
        targetDate = todayDate - timedelta(days=i)
        dateStr = targetDate.strftime("%Y-%m-%d")
        hours = round(workMap.get(dateStr, 0.0), 1)
        intensity = 3 if hours >= 4.0 else 2 if hours >= 2.0 else 1 if hours > 0.0 else 0
        heatMapList.append({
            "date": targetDate.strftime("%b %d"),
            "hours": hours,
            "intensity": intensity
        })

    # 5. Accurate task completion counts (fixes 0% completion rate bug)
    countsRow = cursor.execute("""
        SELECT COUNT(*) AS total_tasks,
               COALESCE(SUM(CASE WHEN is_completed = 1 THEN 1 ELSE 0 END), 0) AS completed_tasks
        FROM tasks
    """).fetchone()

    return {
        "onTaskSeconds": onTaskSeconds,
        "offTaskSeconds": offTaskSeconds,
        "taskTimeData": taskTimeData,
        "streak": streak,
        "heatMap": heatMapList,
        "totalTasks": countsRow["total_tasks"] if countsRow else 0,
        "completedTasks": countsRow["completed_tasks"] if countsRow else 0,
    }


def getDailyInsights(connection):
    cursor = connection.cursor()
    dayStart = datetime.now().strftime("%Y-%m-%d 00:00:00")

    # Peak focus hour (sargable timestamp predicate uses idx_time_logs_timestamp)
    cursor.execute("""
        SELECT CAST(strftime('%H', timestamp) AS INTEGER) AS hour
        FROM time_logs
        WHERE is_on_task = 1 AND timestamp >= ?
        GROUP BY hour
        ORDER BY SUM(duration_seconds) DESC
        LIMIT 1
    """, (dayStart,))
    peakHourRow = cursor.fetchone()
    peakHour = peakHourRow["hour"] if peakHourRow else None

    # Top task today from daily_focus
    todayStr = datetime.now().strftime("%Y-%m-%d")
    cursor.execute("""
        SELECT t.title, (d.on_sec + d.off_sec) AS total_seconds
        FROM daily_focus d
        JOIN tasks t ON d.task_id = t.id
        WHERE d.day = ?
        ORDER BY total_seconds DESC
        LIMIT 1
    """, (todayStr,))
    topTaskRow = cursor.fetchone()
    topTask = topTaskRow["title"] if topTaskRow else "None"

    # Distraction count today (sargable)
    cursor.execute("""
        SELECT COUNT(*) AS distraction_count
        FROM time_logs
        WHERE is_on_task = 0 AND timestamp >= ?
    """, (dayStart,))
    distractionRow = cursor.fetchone()
    distractionCount = distractionRow["distraction_count"] or 0

    return {
        "peakHour": peakHour,
        "topTask": topTask,
        "distractionCount": distractionCount
    }


def backupDatabase(connection, targetPath):
    """
    Creates a safe, compacted, standalone SQLite backup while in WAL mode using VACUUM INTO.
    Raw file copies are unsafe in WAL mode because committed frames may reside in the -wal file.
    """
    resolved = os.path.abspath(targetPath)
    parent = os.path.dirname(resolved)
    if parent:
        os.makedirs(parent, exist_ok=True)

    # VACUUM INTO fails if the destination file already exists
    if os.path.exists(resolved):
        os.remove(resolved)

    # VACUUM INTO cannot run inside an open explicit transaction
    if connection.in_transaction:
        connection.commit()

    # Parameter substitution is unsupported for VACUUM INTO filenames; escape single quotes safely
    escaped = resolved.replace("'", "''")
    connection.execute(f"VACUUM INTO '{escaped}'")

    # Verify backup structural integrity before reporting success
    checkConn = sqlite3.connect(f"file:{resolved}?mode=ro", uri=True)
    try:
        result = checkConn.execute("PRAGMA quick_check;").fetchone()[0]
        if result != "ok":
            raise RuntimeError(f"Backup integrity check failed: {result}")
    finally:
        checkConn.close()

    return {
        "success": True,
        "path": resolved,
        "bytes": os.path.getsize(resolved),
    }


# Self-test block to verify table creation, migrations, and DB operations when run standalone
if __name__ == "__main__":
    print("Testing Orbit Database initialization & v1->v2 migration...")
    testDb = "orbit_test.db"
    for suffix in ("", "-shm", "-wal"):
        if os.path.exists(testDb + suffix):
            os.remove(testDb + suffix)

    # Simulate a v1 database with a var() color and time_logs
    testConn = getDatabaseConnection(testDb)
    createTables(testConn)
    testConn.execute("PRAGMA user_version = 1;")
    testConn.execute("DELETE FROM daily_focus;")
    taskId = createNewTask(testConn, "Sample Task", "For testing purposes", priority="High", color="var(--status-error)")
    logTimeSpent(testConn, taskId, 120, 1, "code.exe", "editor")
    testConn.commit()

    # Re-run createTables to trigger v1 -> v2 migration
    createTables(testConn)
    ver = testConn.execute("PRAGMA user_version;").fetchone()[0]
    assert ver == 2, f"Expected user_version=2, got {ver}"
    taskRow = getTaskById(testConn, taskId)
    assert taskRow["color"] is None, f"Expected var() color cleared, got {taskRow['color']}"
    rollupSum = testConn.execute("SELECT SUM(on_sec) FROM daily_focus").fetchone()[0]
    assert rollupSum == 120, f"Expected daily_focus on_sec=120, got {rollupSum}"

    # Verify updateTask ignores non-whitelisted columns
    updateTask(testConn, taskId, **{"title = 'hacked'; --": "bad", "priority": "Low"})
    assert getTaskById(testConn, taskId)["priority"] == "Low"

    testConn.close()
    for suffix in ("", "-shm", "-wal"):
        if os.path.exists(testDb + suffix):
            os.remove(testDb + suffix)

    print("Database & migration tests passed cleanly.")
