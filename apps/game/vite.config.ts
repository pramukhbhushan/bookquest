import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: { port: 5174 },
  build: { target: "es2020", assetsInlineLimit: 0, chunkSizeWarningLimit: 1600 },
});
