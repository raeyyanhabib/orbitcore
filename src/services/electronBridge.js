// src/services/electronBridge.js
// Safe IPC wrapper around window.electronAPI exposed by electron/preload.js.
// Keeps renderer modules decoupled from raw globals and avoids crashes in browser previews.

function getApi() {
  return typeof window !== "undefined" && window.electronAPI ? window.electronAPI : null;
}

export function sendTaskAction(action, payload = {}) {
  const api = getApi();
  if (api && typeof api.sendTaskAction === "function") {
    api.sendTaskAction(action, payload);
  }
}

export function onReceiveFromMain(channel, callback) {
  const api = getApi();
  if (api && typeof api.onReceiveFromMain === "function") {
    api.onReceiveFromMain(channel, callback);
  }
}

export function writeLogEntry(level, message) {
  const api = getApi();
  if (api && typeof api.writeLogEntry === "function") {
    api.writeLogEntry(level, message);
  }
}

export function openLogFile() {
  const api = getApi();
  if (api && typeof api.openLogFile === "function") {
    api.openLogFile();
  }
}

export function getDataDirectory() {
  const api = getApi();
  if (api && typeof api.getDataDirectory === "function") {
    return api.getDataDirectory();
  }
  return Promise.resolve("");
}
