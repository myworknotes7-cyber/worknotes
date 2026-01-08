import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // если ваши запросы идут как /api/...
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
      // если запрос токена идёт как /token (по скрину имя "token" — возможно так и есть)
      "/token": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
});
