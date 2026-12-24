import { defineConfig } from "vite";

// Plain Vite build: no framework, so the app starts fast and stays tiny.
export default defineConfig({
  root: "src",
  publicDir: "public",
  build: { outDir: "../dist", emptyOutDir: true, target: "es2022", sourcemap: false },
  server: { port: 5173 },
});
