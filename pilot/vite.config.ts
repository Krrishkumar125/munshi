import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { offlineShell } from "../frontend/vite.config.js";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  plugins: [react(), offlineShell(new URL("./index.html", import.meta.url))],
  preview: {
    host: "127.0.0.1",
    port: 4174,
    strictPort: true,
    headers: { "Permissions-Policy": "microphone=(), camera=(), geolocation=()", "X-Frame-Options": "DENY" },
  },
});
