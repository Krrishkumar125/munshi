import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

// Vite injects CSS and opens a local reload socket during development.
// Keep the restrictive policy in the source HTML and in every production build.
const localPreview: Plugin = {
  name: "munshi-local-preview",
  apply: "serve",
  transformIndexHtml(html, context) {
    if (context.path !== "/dukaan.html") return html;
    return html
      .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
      .replace("connect-src 'none'", "connect-src 'self' ws://localhost:* ws://127.0.0.1:*");
  },
};

export function offlineShell(html = new URL("./index.html", import.meta.url), shop = false): Plugin {
  return {
    name: "munshi-offline-shell",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const licenses = ["dm-sans", "noto-sans-devanagari"].map((family) =>
        readFileSync(new URL("../node_modules/@fontsource-variable/" + family + "/LICENSE", import.meta.url), "utf8")
      );
      this.emitFile({ type: "asset", fileName: "font-licenses.txt", source: licenses.join("\n") });
      // Use the emitted filenames so every deployed build caches the right assets.
      const shell = Object.keys(bundle).filter((name) => /\.(html|js|css|webp|woff2)$/.test(name));
      const extra = shop ? ["munshi.webmanifest", "munshi-icon.svg", "munshi-192.png", "munshi-512.png"] : [];
      shell.push(...extra);
      const worker = readFileSync(new URL("./offline.js", import.meta.url), "utf8");
      const hash = createHash("sha256");
      if (shop) hash.update(readFileSync(new URL("./dukaan.html", import.meta.url)));
      for (const file of extra) hash.update(readFileSync(new URL("./public/" + file, import.meta.url)));
      const version = hash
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
  plugins: [react(), localPreview, offlineShell(undefined, true)],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL("./index.html", import.meta.url)),
        dukaan: fileURLToPath(new URL("./dukaan.html", import.meta.url)),
      },
    },
  },
  server: { fs: { allow: [fileURLToPath(new URL("..", import.meta.url))] } },
});
