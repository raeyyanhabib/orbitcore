# scripts/seed_perf_db.py
# Generates a realistic benchmark SQLite database (200 tasks, 200k time_logs over 90 days)
# Usage: python scripts/seed_perf_db.py [output_path]

import os
import sys
import random
import tempfile
from datetime import datetime, timedelta

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "backend"))
import db


def seed(db_path):
    if os.path.exists(db_path):
        os.remove(db_path)

    conn = db.getDatabaseConnection(db_path)
    db.createTables(conn)

    priorities = ["High", "Medium", "Low"]
    colors = {"High": "#FF6464", "Medium": "#F0A36E", "Low": "#6BD8CB"}
    types = ["One-Time", "Daily", "Recurring"]
    apps = ["code.exe", "chrome.exe", "windowsterminal.exe", "obsidian.exe", "discord.exe"]

    now = datetime.now()
    task_ids = []
    with conn:
        for i in range(200):
            p = priorities[i % 3]
            is_done = 1 if i < 60 else 0
            dl = (now + timedelta(hours=random.randint(-24, 240))).strftime("%Y-%m-%dT%H:%M") if i % 4 == 0 else None
            cur = conn.execute(
                """
                INSERT INTO tasks (title, description, notes, priority, tags, type, target_apps, color, deadline, is_completed)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    f"Benchmark Task #{i + 1}",
                    "Sample description for performance testing.",
                    "Sample notes.",
                    p,
                    '["perf","study"]',
                    types[i % 3],
                    "code.exe,windowsterminal.exe",
                    colors[p],
                    dl,
                    is_done,
                ),
            )
            task_ids.append(cur.lastrowid)

        batch = []
        for i in range(200_000):
            ts = (now - timedelta(seconds=random.randint(0, 90 * 86400))).strftime("%Y-%m-%d %H:%M:%S")
            tid = random.choice(task_ids)
            on_task = 1 if random.random() < 0.82 else 0
            batch.append((tid, ts, 3, on_task, random.choice(apps), "Benchmark Window"))
            if len(batch) >= 10_000:
                conn.executemany(
                    "INSERT INTO time_logs (task_id, timestamp, duration_seconds, is_on_task, app_name, window_title) VALUES (?, ?, ?, ?, ?, ?)",
                    batch,
                )
                batch.clear()
        if batch:
            conn.executemany(
                "INSERT INTO time_logs (task_id, timestamp, duration_seconds, is_on_task, app_name, window_title) VALUES (?, ?, ?, ?, ?, ?)",
                batch,
            )

        # Backfill daily_focus rollup
        conn.execute(
            """
            INSERT INTO daily_focus (day, task_id, on_sec, off_sec)
            SELECT DATE(timestamp), task_id,
                   SUM(CASE WHEN is_on_task = 1 THEN duration_seconds ELSE 0 END),
                   SUM(CASE WHEN is_on_task = 0 THEN duration_seconds ELSE 0 END)
            FROM time_logs
            WHERE task_id IS NOT NULL
            GROUP BY DATE(timestamp), task_id
            ON CONFLICT(day, task_id) DO UPDATE SET
                on_sec = excluded.on_sec,
                off_sec = excluded.off_sec
            """
        )

    conn.close()
    print(f"Seeded benchmark DB at: {db_path}")


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), "orbit_perf.db")
    seed(target)
