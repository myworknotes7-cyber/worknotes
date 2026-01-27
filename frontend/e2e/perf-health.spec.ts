import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeed } from "./helpers/dev-seed";

const DOM_CONTENT_LOADED_BUDGET_MS = 8000;
const AUTOSORT_INTERACTION_BUDGET_MS = 6000;

test.describe("@perf", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
      route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: "window.Telegram = window.Telegram || {}; window.Telegram.WebApp = window.Telegram.WebApp || {};",
      });
    });
  });

  async function authAndSeed(page, request, label: string) {
    const tgUserId = Date.now() + Math.floor(Math.random() * 1000);
    const resp = await request.post(backendUrl(`/api/dev/token?tg_user_id=${tgUserId}`));
    const body = await resp.text();
    console.log(`[${label}] dev/token status=${resp.status()} body=${body}`);
    expect(resp.ok()).toBeTruthy();
    const token = (JSON.parse(body) as { access_token: string }).access_token;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeed(request, token, { dataset: "LARGE", reset: true, label });
  }

  test("home navigation timing stays within budget", async ({ page, request }) => {
    await authAndSeed(page, request, "perf-home");

    await page.goto("/#/");
    const nav = await page.evaluate(() => {
      const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (!entry) return null;
      return {
        domContentLoaded: entry.domContentLoadedEventEnd - entry.startTime,
        loadEventEnd: entry.loadEventEnd - entry.startTime,
      };
    });

    expect(nav, "navigation timing entry").not.toBeNull();
    const domContentLoaded = nav?.domContentLoaded ?? 0;
    expect(domContentLoaded).toBeGreaterThan(0);
    expect(domContentLoaded).toBeLessThanOrEqual(DOM_CONTENT_LOADED_BUDGET_MS);
  });

  test("autosort apply interaction stays within budget", async ({ page, request }) => {
    await authAndSeed(page, request, "perf-autosort");

    await page.goto("/#/");
    await expect(page.getByTestId("autosort-run")).toBeVisible();

    const start = Date.now();
    await page.getByTestId("autosort-run").click();
    await expect(page.getByText(/Авторазбор завершён/)).toBeVisible({ timeout: 15000 });
    const elapsed = Date.now() - start;
    console.log(`[perf] autosort elapsed=${elapsed}ms`);
    expect(elapsed).toBeLessThanOrEqual(AUTOSORT_INTERACTION_BUDGET_MS);
  });
});
