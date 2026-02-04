import { defineConfig, devices } from "@playwright/test";

const headlessEnv = process.env.PW_HEADLESS;
const headless =
  headlessEnv === "1" || headlessEnv === "true"
    ? true
    : headlessEnv === "0" || headlessEnv === "false"
      ? false
      : false;

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  reporter: [
    ["line"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
    ["blob", { outputDir: "blob-report" }],
  ],
  outputDir: "test-results",
  preserveOutput: "always",
  use: {
    baseURL: "http://localhost:5173",
    headless,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  timeout: 60_000,
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], browserName: "chromium" },
      grepInvert: /@mobile/,
    },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"], browserName: "firefox" },
      grepInvert: /@mobile/,
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"], browserName: "webkit" },
      grepInvert: /@mobile/,
    },
    {
      name: "mobile-safari",
      use: { ...devices["iPhone 13"] },
      grep: /@mobile/,
    },
  ],
});
