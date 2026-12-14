import fs from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";
import tailwindcss from "@tailwindcss/vite";

const fromRoot = (p) => fileURLToPath(new URL(p, import.meta.url));

function readBackendTargetFromConfig() {
  let host = "127.0.0.1";
  let port = 8080;
  try {
    const raw = fs.readFileSync(fromRoot("./config.toml"), "utf8");
    const hostMatch = raw.match(/^\s*ServerHost\s*=\s*['"]([^'"]+)['"]/m);
    const portMatch = raw.match(/^\s*ServerPort\s*=\s*(\d+)/m);
    if (hostMatch && hostMatch[1]) {
      const h = hostMatch[1].trim();
      host = h === "0.0.0.0" || h === "::" ? "127.0.0.1" : h;
    }
    if (portMatch && portMatch[1]) {
      const p = parseInt(portMatch[1], 10);
      if (p > 0 && p <= 65535) port = p;
    }
  } catch (_) {}
  return { host, port };
}

const backend = readBackendTargetFromConfig();

export default defineConfig({
  root: fromRoot("./assets/src"),
  publicDir: fromRoot("./assets/public"),
  plugins: [tailwindcss(), solidPlugin()],
  resolve: {
    alias: {
      "@": fromRoot("./assets/src"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: `http://${backend.host}:${backend.port}`,
        changeOrigin: true,
      },
      "/ws": {
        target: `ws://${backend.host}:${backend.port}`,
        ws: true,
      },
    },
  },
  build: {
    outDir: fromRoot("./assets/dist"),
    emptyOutDir: true,
    target: "es2022",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/solid-js") || id.includes("node_modules/@solidjs")) {
            return "vendor-solid";
          }
          return undefined;
        },
      },
    },
  },
});
