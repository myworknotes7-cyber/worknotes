import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import UnoCSS from "unocss/vite";
export default defineConfig({
  plugins: [react(),UnoCSS()],
  server: {
    proxy: {
      /**
       * Local dev proxy → Backend
       *
       * IMPORTANT:
       * - Backend по умолчанию поднимается на 8000.
       * - Если VITE_API_TARGET не задан, используем 8000 по умолчанию.
       */
      "/api": {
        target: process.env.VITE_API_TARGET || "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      // если запрос токена идёт как /token
      "/token": {
        target: process.env.VITE_API_TARGET || "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
});
