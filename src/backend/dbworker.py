# src/backend/dbworker.py
# Single-writer SQLite worker thread.
# Owns one persistent WAL connection and drains jobs sequentially via queue.Queue.

import queue
import threading
import db


class DBWorker:
    def __init__(self, db_path):
        self.db_path = db_path
        self._queue = queue.Queue()
        self._stop_event = threading.Event()
        self._conn = None
        self._thread = threading.Thread(target=self._run, name="OrbitDBWorker", daemon=True)
        self._thread.start()

    def _run(self):
        self._conn = db.getDatabaseConnection(self.db_path)
        while not self._stop_event.is_set():
            try:
                item = self._queue.get(timeout=0.5)
            except queue.Empty:
                continue

            if item is None:
                self._queue.task_done()
                break

            fn, args, kwargs, done_event, result_box = item
            try:
                result_box["value"] = fn(self._conn, *args, **kwargs)
            except Exception as err:
                result_box["error"] = err
            finally:
                done_event.set()
                self._queue.task_done()

        if self._conn:
            try:
                self._conn.close()
            except Exception:
                pass
            self._conn = None

    def submit(self, fn, *args, **kwargs):
        """Execute fn(connection, *args, **kwargs) on the single DB thread and return its result."""
        done_event = threading.Event()
        result_box = {}
        self._queue.put((fn, args, kwargs, done_event, result_box))
        done_event.wait()
        if "error" in result_box:
            raise result_box["error"]
        return result_box.get("value")

    def close(self):
        if self._stop_event.is_set():
            return
        self._stop_event.set()
        self._queue.put(None)
        self._thread.join(timeout=3.0)
