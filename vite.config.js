// vite.config.js
// Configuration file for Vite 8 (Rolldown) build tool and development server

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],

  // CRITICAL: Electron loads files locally from disk (file:/// protocol).
  base: "./",

  build: {
    outDir: "dist",
    emptyOutDir: true,
    chunkSizeWarningLimit: 600,
  },

  server: {
    port: 5173,
    strictPort: true,
  },
});
