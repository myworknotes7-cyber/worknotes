import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // если ваши запросы идут как /api/...
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      // если запрос токена идёт как /token (по скрину имя "token" — возможно так и есть)
      "/token": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
});
