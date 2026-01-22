import { defineConfig } from "@playwright/test";

const baseURL =
  process.env.E2E_BASE_URL ||
  process.env.BASE_URL ||
  process.env.PLAYWRIGHT_BASE_URL ||
  "http://127.0.0.1:5173";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  timeout: 60_000,
});
