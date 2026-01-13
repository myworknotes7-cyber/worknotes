import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import UnoCSS from "unocss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "VITE_");
  const apiTarget = env.VITE_API_TARGET || "http://127.0.0.1:8000";

  return {
    plugins: [react(),UnoCSS()],
    server: {
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true },
        "/token": { target: apiTarget, changeOrigin: true },
      },
    },
  };
});
