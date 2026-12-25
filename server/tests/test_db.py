# server/tests/test_db.py
# Zero-dependency stdlib unittest suite for OrbitCore's SQLite WAL layer & single-writer DBWorker.
# Run via: python -m unittest discover -s server/tests -v

import os
import sqlite3
import sys
import tempfile
import threading
import unittest

SERVER_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if SERVER_DIR not in sys.path:
    sys.path.insert(0, SERVER_DIR)

import db
from dbworker import DBWorker


class TestOrbitDatabase(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmpdir.name, "test_orbit.db")
        self.conn = db.getDatabaseConnection(self.db_path)
        db.createTables(self.conn)

    def tearDown(self):
        self.conn.close()
        self.tmpdir.cleanup()

    def test_schema_version_and_indexes(self):
        ver = self.conn.execute("PRAGMA user_version;").fetchone()[0]
        self.assertEqual(ver, 2)
        tables = {
            row[0]
            for row in self.conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table';"
            ).fetchall()
        }
        self.assertTrue({"tasks", "time_logs", "daily_focus", "web_research", "settings"} <= tables)

    def test_v1_to_v2_migration_clears_var_color_and_backfills_rollups(self):
        # Downgrade version stamp and clear rollup to emulate a pre-migration v1 DB
        self.conn.execute("PRAGMA user_version = 1;")
        self.conn.execute("DELETE FROM daily_focus;")
        tid = db.createNewTask(
            self.conn,
            "Legacy Task",
            priority="High",
            color="var(--status-error)",
        )
        db.logTimeSpent(self.conn, tid, 95, 1, "code.exe", "editor")
        self.conn.commit()

        db.createTables(self.conn)

        self.assertEqual(self.conn.execute("PRAGMA user_version;").fetchone()[0], 2)
        task = db.getTaskById(self.conn, tid)
        self.assertIsNone(task["color"])
        total_on = self.conn.execute("SELECT SUM(on_sec) FROM daily_focus;").fetchone()[0]
        self.assertEqual(total_on, 95)

    def test_update_task_enforces_column_whitelist(self):
        tid = db.createNewTask(self.conn, "Safe Task", priority="Medium", notes="initial")
        # Attempt SQL-injection style column key alongside valid whitelisted fields
        db.updateTask(
            self.conn,
            tid,
            **{
                "title = 'hacked'; --": "malicious",
                "priority": "Low",
                "notes": "updated note",
            },
        )
        task = db.getTaskById(self.conn, tid, includeDetails=True)
        self.assertEqual(task["title"], "Safe Task")
        self.assertEqual(task["priority"], "Low")
        self.assertEqual(task["notes"], "updated note")

    def test_log_time_batch_updates_rollup_and_analytics(self):
        tid = db.createNewTask(self.conn, "Deep Work Task", priority="High")
        done_id = db.createNewTask(self.conn, "Finished Task", priority="Low")
        db.updateTask(self.conn, done_id, is_completed=1)

        db.logTimeSpentBatch(
            self.conn,
            [
                {
                    "task_id": tid,
                    "duration_seconds": 600,
                    "is_on_task": 1,
                    "app_name": "code.exe",
                    "window_title": "VS Code",
                },
                {
                    "task_id": tid,
                    "duration_seconds": 120,
                    "is_on_task": 0,
                    "app_name": "chrome.exe",
                    "window_title": "YouTube",
                },
            ],
        )

        rollup = self.conn.execute(
            "SELECT on_sec, off_sec FROM daily_focus WHERE task_id = ?;", (tid,)
        ).fetchone()
        self.assertEqual(rollup["on_sec"], 600)
        self.assertEqual(rollup["off_sec"], 120)

        analytics = db.getAnalytics(self.conn, 7)
        self.assertEqual(analytics["totalTasks"], 2)
        self.assertEqual(analytics["completedTasks"], 1)
        self.assertEqual(analytics["onTaskSeconds"], 600)
        self.assertEqual(analytics["offTaskSeconds"], 120)

    def test_backup_database_vacuum_into_and_overwrite(self):
        tid = db.createNewTask(self.conn, "Backed Up Task", priority="High", notes="important")
        db.logTimeSpent(self.conn, tid, 300, 1, "code.exe", "editor")
        backup_path = os.path.join(self.tmpdir.name, "snapshot.db")

        res1 = db.backupDatabase(self.conn, backup_path)
        self.assertTrue(res1["success"])
        self.assertGreater(res1["bytes"], 0)

        # Second backup must cleanly replace an existing destination file
        db.updateTask(self.conn, tid, title="Backed Up Task v2")
        res2 = db.backupDatabase(self.conn, backup_path)
        self.assertTrue(res2["success"])

        bconn = sqlite3.connect(backup_path)
        try:
            check = bconn.execute("PRAGMA quick_check;").fetchone()[0]
            self.assertEqual(check, "ok")
            title = bconn.execute("SELECT title FROM tasks WHERE id = ?;", (tid,)).fetchone()[0]
            self.assertEqual(title, "Backed Up Task v2")
        finally:
            bconn.close()

    def test_dbworker_serializes_concurrent_writes(self):
        worker_db = os.path.join(self.tmpdir.name, "worker_orbit.db")
        worker = DBWorker(worker_db)
        try:
            worker.submit(db.createTables)
            errors = []

            def create_batch(start_idx):
                try:
                    for i in range(10):
                        worker.submit(db.createNewTask, f"Thread Task {start_idx}-{i}")
                except Exception as err:
                    errors.append(err)

            threads = [threading.Thread(target=create_batch, args=(t,)) for t in range(4)]
            for t in threads:
                t.start()
            for t in threads:
                t.join()

            self.assertEqual(errors, [])
            page = worker.submit(db.getTaskList, 100, 0)
            self.assertEqual(page["total"], 40)
        finally:
            worker.close()


if __name__ == "__main__":
    unittest.main()
