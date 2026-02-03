import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeed } from "./helpers/dev-seed";

const PROCESS_FIRST_RENDER_BUDGET_MS = 8000;
const PROCESS_INTERACTION_BUDGET_MS = 2500;

test.describe.skip("@perf @skeleton process perf smoke", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
      route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: "window.Telegram = window.Telegram || {}; window.Telegram.WebApp = window.Telegram.WebApp || {};",
      });
    });
  });

  function uniqueTgUserId(): number {
    return Date.now() + Math.floor(Math.random() * 1000);
  }

  async function authAndSeed(page, request, label: string) {
    const resp = await request.post(backendUrl(`/api/dev/token?tg_user_id=${uniqueTgUserId()}`));
    const body = await resp.text();
    console.log(`[${label}] dev/token status=${resp.status()} body=${body}`);
    expect(resp.ok()).toBeTruthy();
    const token = (JSON.parse(body) as { access_token: string }).access_token;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeed(request, token, { dataset: "LARGE", reset: true, label });
  }

  test("process initial render stays within budget", async ({ page, request }) => {
    await authAndSeed(page, request, "perf-process-render");

    // TODO: define a reliable mark for "process loaded" (e.g. window.__perf.mark)
    // and replace Date.now with performance marks.
    const start = Date.now();
    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });
    const elapsed = Date.now() - start;

    console.log(`[perf] process initial render elapsed=${elapsed}ms`);
    expect(elapsed).toBeLessThanOrEqual(PROCESS_FIRST_RENDER_BUDGET_MS);
  });

  test("process interaction latency stays within budget", async ({ page, request }) => {
    await authAndSeed(page, request, "perf-process-interaction");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const firstItem = page.locator('[data-testid^="manual-item-"]').first();
    await expect(firstItem).toBeVisible();
    const id = (await firstItem.getAttribute("data-testid"))!.replace("manual-item-", "");

    const start = Date.now();
    await page.getByTestId(`manual-item-checkbox-${id}`).check();
    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("manual-focus")).toBeVisible();
    const elapsed = Date.now() - start;

    console.log(`[perf] process focus interaction elapsed=${elapsed}ms`);
    expect(elapsed).toBeLessThanOrEqual(PROCESS_INTERACTION_BUDGET_MS);
  });
});
