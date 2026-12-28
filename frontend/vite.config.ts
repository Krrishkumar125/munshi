import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

export function offlineShell(html = new URL("./index.html", import.meta.url)): Plugin {
  return {
    name: "munshi-offline-shell",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      // Use the emitted filenames so every deployed build caches the right assets.
      const shell = Object.keys(bundle).filter((name) => /\.(html|js|css)$/.test(name));
      const worker = readFileSync(new URL("./offline.js", import.meta.url), "utf8");
      const version = createHash("sha256")
        .update(worker)
        .update(JSON.stringify(shell))
        .update(readFileSync(html))
        .digest("hex")
        .slice(0, 16);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source:
          "const version = " +
          JSON.stringify(version) +
          ", shell = " +
          JSON.stringify(shell) +
          ";\n" +
          worker,
      });
    },
  };
}

export default defineConfig({
  root,
  base: "./",
  plugins: [react(), offlineShell()],
  build: { outDir: "dist", emptyOutDir: true },
  server: { fs: { allow: [fileURLToPath(new URL("..", import.meta.url))] } },
});
