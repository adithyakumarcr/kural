import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";
import { devHost } from "./dev-host.js";

const root = fileURLToPath(new URL(".", import.meta.url));      // (its pathname is "/D:/…" on Windows)
// The page is loaded from a file in the app, so every address is relative. The stand-in host stays a chunk of its own.
export default defineConfig({
  root,
  base: "./",
  plugins: [vue(), devHost()],
  server: { port: 5300, fs: { allow: [root + ".."] } },
  build: { outDir: "dist", emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 2000 },
  logLevel: "warn",
});
