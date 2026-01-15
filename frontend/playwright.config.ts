import { defineConfig } from "@playwright/test";

const baseURL = process.env.BASE_URL || process.env.PLAYWRIGHT_BASE_URL || "http://localhost:5173";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL,
  },
});
