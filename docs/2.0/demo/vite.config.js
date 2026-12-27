import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { viteSingleFile } from "vite-plugin-singlefile";

// one HTML file with everything inside
export default defineConfig({
  plugins: [vue(), viteSingleFile({ removeViteModuleLoader: true })],
  build: { outDir: "dist", emptyOutDir: true, assetsInlineLimit: 1e9, cssCodeSplit: false, chunkSizeWarningLimit: 1e5, target: "es2022" },
  worker: { format: "iife" },
  logLevel: "warn",
});
