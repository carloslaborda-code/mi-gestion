import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import process from "node:process";

const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],

  // Opciones para Tauri (solo aplican en `tauri dev` / `tauri build`)
  // 1. No ocultar los errores de Rust
  clearScreen: false,
  // 2. Tauri espera un puerto fijo
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    // 3. No vigilar src-tauri
    watch: { ignored: ["**/src-tauri/**"] },
  },

  // react-pdf (~1,2 MB) va en su propio fragmento y solo se carga al exportar un PDF.
  build: { chunkSizeWarningLimit: 1500 },

  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
