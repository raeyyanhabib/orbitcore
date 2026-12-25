// scripts/verify_contracts.mjs
// Zero-dependency static IPC contract verifier.
// Asserts that electron/preload.js, electron/main.js, server/monitor.py, and src/
// stay in lockstep so renamed or missing IPC actions can never silently fail at runtime.

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

function readText(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function walkFiles(dir, exts = [".js", ".jsx", ".mjs"]) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

function extractStringArray(source, name) {
  const re = new RegExp(`const\\s+${name}\\s*=\\s*\\[([\\s\\S]*?)\\]`);
  const match = source.match(re);
  if (!match) throw new Error(`Could not find array '${name}'`);
  return new Set([...match[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]));
}

function extractPythonSet(source, name) {
  const re = new RegExp(`${name}\\s*=\\s*\\{([\\s\\S]*?)\\}`);
  const match = source.match(re);
  if (!match) throw new Error(`Could not find Python set '${name}'`);
  return new Set([...match[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]));
}

const preloadSrc = readText("electron/preload.js");
const mainSrc = readText("electron/main.js");
const monitorSrc = readText("server/monitor.py");

const preloadActions = extractStringArray(preloadSrc, "allowedActions");
const preloadChannels = extractStringArray(preloadSrc, "allowedChannels");
const pythonActions = extractPythonSet(monitorSrc, "ALLOWED_ACTIONS");
const mainActions = new Set(
  [...mainSrc.matchAll(/action\s*===\s*["']([^"']+)["']/g)].map((m) => m[1])
);

const rendererActions = new Set();
const rendererChannels = new Set();
for (const file of walkFiles(path.join(ROOT, "src"))) {
  const content = fs.readFileSync(file, "utf8");
  for (const m of content.matchAll(/sendTaskAction\(\s*["']([^"']+)["']/g)) {
    rendererActions.add(m[1]);
  }
  for (const m of content.matchAll(/onReceiveFromMain\(\s*["']([^"']+)["']/g)) {
    rendererChannels.add(m[1]);
  }
}

const errors = [];

// 1. Every renderer sendTaskAction(...) must be whitelisted in preload.js and handled
for (const action of rendererActions) {
  if (!preloadActions.has(action)) {
    errors.push(`Renderer action '${action}' is missing from electron/preload.js allowedActions`);
  }
  if (!mainActions.has(action) && !pythonActions.has(action)) {
    errors.push(`Renderer action '${action}' has no handler in electron/main.js or server/monitor.py`);
  }
}

// 2. Every renderer onReceiveFromMain(...) channel must be whitelisted in preload.js
for (const channel of rendererChannels) {
  if (!preloadChannels.has(channel)) {
    errors.push(`Renderer channel '${channel}' is missing from electron/preload.js allowedChannels`);
  }
}

// 3. Every preload.js allowedAction must map to a real handler
for (const action of preloadActions) {
  if (!mainActions.has(action) && !pythonActions.has(action)) {
    errors.push(`Preload action '${action}' has no handler in electron/main.js or server/monitor.py`);
  }
}

if (errors.length > 0) {
  console.error("IPC contract verification FAILED:\n" + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}

console.log(
  `IPC contract verification PASSED (${preloadActions.size} actions, ${preloadChannels.size} channels, ${rendererActions.size} renderer calls checked).`
);
