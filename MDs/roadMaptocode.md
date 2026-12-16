# Orbit Task Tracker - Step-by-Step Development Roadmap

Welcome to the **Orbit Task Tracker** codebase! This roadmap is designed to help you build the entire application step-by-step. You will learn how to integrate an **Electron + React** desktop frontend with a **Python background monitor** using **SQLite** for database tracking and **Three.js** for interactive 3D solar system rendering.

---

## 🏗️ Architecture Overview

The app operates on a hybrid architecture:
```mermaid
graph TD
    A[Electron Main Process] <-->|IPC| B[React Renderer Process]
    A <-->|Stdio JSON IPC| C[Python Background Monitor]
    C <-->|SQLite Queries| D[(SQLite Database)]
    B <-->|Canvas/WebGL| E[Three.js Solar System]
```

1. **Frontend (Electron + React + Tailwind v3 + Three.js)**: Runs the user interface. It has two modes:
   - **Dashboard Mode**: Traditional React app with forms, metrics charts, and configurations.
   - **Orbit Mode**: Transparent, frame-less, desktop-pinned window rendering a 3D Canvas solar system using Three.js.
2. **Backend (Python)**: Runs in the background as a subprocess spawned by Electron.
   - Monitors active window process name and title every 3 seconds using `psutil` and `win32gui`.
   - Executes web research asynchronously using `duckduckgo-search` when new tasks are added.
   - Plays random accountability beeps using the built-in `winsound` library.
3. **Database (SQLite)**: Stores tasks, settings, time tracking history, and web research data. Both the Python monitor and Electron can read/write to the SQLite DB, but we will centralize DB operations in Python or Electron to prevent write lock conflicts. *We will configure the Python backend to manage the database and expose actions to Electron.*

---

## 🗄️ Database Schema

We will use SQLite (`orbit_tracker.db`). Below is the database schema that Python will initialize.

```sql
-- Tasks table
CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    notes TEXT,
    priority TEXT CHECK(priority IN ('High', 'Medium', 'Low')) DEFAULT 'Medium',
    tags TEXT,                     -- JSON-formatted string: '["coding", "study"]'
    type TEXT CHECK(type IN ('One-Time', 'Daily', 'Recurring')) DEFAULT 'One-Time',
    interval_days INTEGER DEFAULT 1, -- Cycles for recurring tasks
    target_apps TEXT,              -- Comma-separated process names: "code.exe,chrome.exe"
    color TEXT,                    -- Hex code representation
    is_completed INTEGER DEFAULT 0, -- 0 = active, 1 = completed
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME
);

-- Time tracking logs
CREATE TABLE IF NOT EXISTS time_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    duration_seconds INTEGER NOT NULL,
    is_on_task INTEGER CHECK(is_on_task IN (0, 1)),
    app_name TEXT,                 -- e.g., "code.exe"
    window_title TEXT,             -- e.g., "App.jsx - orbitcore"
    FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

-- Web research cache
CREATE TABLE IF NOT EXISTS web_research (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER UNIQUE,
    tips TEXT,                     -- JSON-formatted string of research guidelines/one-liners
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

-- App settings (key-value store)
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
```

---

## 🛣️ Step-by-Step Implementation Guide

Follow these steps to build and run the app. Try writing the files in order!

### Step 1: Tailwind CSS & PostCSS Configuration
First, set up Tailwind CSS configurations so that styling loads correctly.

Create [tailwind.config.js](file:///d:/Personal/orbitcore/tailwind.config.js):
```javascript
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class', // allows manual toggling of light/dark modes
  theme: {
    extend: {
      colors: {
        space: {
          900: '#0B0D17',
          800: '#161925',
          700: '#232946',
        }
      }
    },
  },
  plugins: [],
}
```

Create [postcss.config.js](file:///d:/Personal/orbitcore/postcss.config.js):
```javascript
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}
```

---

### Step 2: Vite Configuration (`vite.config.js`)
Since Electron uses local file systems, Vite needs to build in relative paths, and we should disable external browser launches.

Create [vite.config.js](file:///d:/Personal/orbitcore/vite.config.js):
```javascript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './', // Crucial for Electron to load assets using relative paths
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: true,
  }
});
```

---

### Step 3: Python SQLite Database Wrapper (`src/backend/db.py`)
This script initializes the database tables, defines helper functions to query/insert tasks, write logs, and fetch settings.

Create [src/backend/db.py](file:///d:/Personal/orbitcore/src/backend/db.py):
*   Initialize connection to `orbit_tracker.db`.
*   Run the DDL scripts to create tables.
*   Expose helper functions like `get_all_tasks()`, `create_task(...)`, `log_time(...)`, `save_research(...)`.

---

### Step 4: Python Background Monitor (`src/backend/monitor.py`)
This script performs active window checking and communication with Electron via Standard Output (`sys.stdout`).

Create [src/backend/monitor.py](file:///d:/Personal/orbitcore/src/backend/monitor.py):
*   **Active App Detection**: Use `win32gui` and `win32process` to find the active window PID, and `psutil.Process(pid).name()` to get the executable name.
*   **Communication Protocol**:
    *   Read commands from `sys.stdin` continuously in a separate thread. Structure: `{"action": "start_task", "task_id": 1, "target_apps": "code.exe,chrome.exe"}`
    *   Write JSON reports to `sys.stdout` every 3 seconds: `{"status": "active_state", "app": "code.exe", "title": "Editor", "on_task": true}`. Flush stdout immediately: `sys.stdout.flush()`.
*   **Web Research**: In a background thread, when a task is created, run `duckduckgo_search` to fetch tips and write them to SQLite.
*   **Random Reminders**: Implement a timer that generates audio beeps using `winsound.Beep(frequency, duration)` at random intervals between 12 and 30 minutes.

---

### Step 5: Electron Main & Preload Scripts
The main process will launch the Electron windows and spawn the Python backend as a child process.

Create [src/preload/preload.js](file:///d:/Personal/orbitcore/src/preload/preload.js):
*   Expose a secure API to React using `contextBridge.exposeInMainWorld('electronAPI', { ... })`.
*   Provide functions like `sendToMain(channel, data)` and `onReceiveFromMain(channel, callback)`.

Create [src/main/main.js](file:///d:/Personal/orbitcore/src/main/main.js):
*   **Spawn Python Subprocess**:
    ```javascript
    const { spawn } = require('child_process');
    const pyProcess = spawn('python', ['./src/backend/monitor.py']);
    ```
*   **Bridges Stdio to IPC**:
    Listen to `pyProcess.stdout` and send parsed JSONs to the React renderer window using `webContents.send('monitor-update', data)`.
*   **Window Modes Manager**:
    *   Create **Dashboard Window** (regular frame window, loads dev server or `dist/index.html`).
    *   Create **Orbit Window** (frameless, transparent: true, alwaysOnTop: true (if translucent-hover is active) or use win32 APIs via Python to bind it behind desktop icons).
    *   Add IPC listeners to switch between these windows smoothly.

---

### Step 6: Frontend Index, Entry, and Styling
Create the entry point files for your React application.

Create [index.html](file:///d:/Personal/orbitcore/index.html):
*   A basic HTML shell containing `<div id="root"></div>` and `<script type="module" src="/src/renderer/main.jsx"></script>`.

Create [src/renderer/index.css](file:///d:/Personal/orbitcore/src/renderer/index.css):
```css
@tailwind base;
@tailwind components;
@tailwind utilities;

body {
  margin: 0;
  font-family: 'Inter', sans-serif;
  background-color: transparent; /* Allows transparency in Orbit Mode */
  overflow: hidden;
}
```

Create [src/renderer/main.jsx](file:///d:/Personal/orbitcore/src/renderer/main.jsx):
*   Standard React initialization using `ReactDOM.createRoot(document.getElementById('root')).render(<App />)`.

---

### Step 7: React Application Shell (`src/renderer/App.jsx`)
Create the core component containing mode state transitions (`'dashboard' | 'orbit'`), active task status, settings configuration, and IPC communication.

Create [src/renderer/App.jsx](file:///d:/Personal/orbitcore/src/renderer/App.jsx):
*   Listen for `monitor-update` updates from Electron's IPC.
*   Manage tasks state (loading them, displaying current active task).
*   Switch view render based on current mode (`dashboard` or `orbit`).

---

### Step 8: Dashboard Mode UI Components
Create high-fidelity screens for adding, viewing, and configuring tasks.
- **Task List & Editor**: Create a table/grid interface to add tasks, configure `target_apps`, priority, and type (one-time, daily, recurring).
- **Productivity Dashboard**: Display a heatmap of hours worked and a pie chart showing on-task vs off-task duration. Use `react-chartjs-2`.

---

### Step 9: Orbit Mode 3D Simulation (`src/renderer/components/OrbitView.jsx`)
This is the highlight visual feature—a 3D space visualizer showing active tasks as planets.

Create [src/renderer/components/OrbitView.jsx](file:///d:/Personal/orbitcore/src/renderer/components/OrbitView.jsx):
*   Use **Three.js** to set up a `Scene`, `Camera`, and `WebGLRenderer` onto a `<canvas>` element.
*   **Central Sun**: Represents the active task or user's focus state. Glows green when on-task, red when off-task.
*   **Planets**: Represent tasks.
    *   **Orbit Distance**: Represents priority (Inner orbits for High priority, outer for Low).
    *   **Orbit Speed**: Proportional to priority (High priority tasks rotate faster).
    *   **Click Interactivity**: Set up a `Raycaster` to detect when a user clicks a planet, opening a tooltip detail panel displaying tracked time and web tips.

---

### Step 10: Desktop Pinning (Advanced Widget Integration)
To enable the **Desktop-Pinned** mode where the widget sticks to the wallpaper behind all active windows:
*   In `src/backend/monitor.py`, you can use `win32gui.SetParent(electron_window_hwnd, desktop_hwnd)` to reparent the Electron window to the shell container (`Progman` or `WorkerW` on Windows).
*   Alternatively, Electron's `win.setVisibleOnAllWorkspaces(true)` and placing it at the bottom-most z-order stack is a simple, cross-platform approach.

---

## 🚀 How to Run the App (Development Mode)

1.  **Start the Vite server (Frontend dev server):**
    ```powershell
    npm run dev
    ```
2.  **Start Electron (in a separate terminal):**
    First, add a script in `package.json`: `"start": "electron ."`
    ```powershell
    npm start
    ```
    *(The Electron main script will automatically spawn the Python monitor process behind the scenes).*

---

### 📝 Key Learning Takeaways from This Setup
*   **Multi-language Integration**: Learn how to bridge JavaScript (for responsive, modern UI) and Python (for raw OS access, file operations, and easy automation).
*   **Subprocess IPC**: Learn how streams (`stdout`, `stdin`) pass structured JSON messages in real-time.
*   **3D WebGL Rendering**: Understand vectors, animation loops, and click-raycasting in Three.js.
*   **Windows OS Hooking**: Gain experience using Win32 API handles to track process changes and modify windows.

Have fun building **Orbit Task Tracker**! Let me know if you want me to write the starting code files for any specific step.
