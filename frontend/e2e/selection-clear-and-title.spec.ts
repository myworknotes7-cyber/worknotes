import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeedE2E } from "./helpers/dev-seed";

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

async function fetchToken(request, label: string) {
  const resp = await request.post(backendUrl(`/api/dev/token?tg_user_id=${uniqueTgUserId()}`));
  const body = await resp.text();
  console.log(`[${label}] dev/token status=${resp.status()} body=${body}`);
  expect(resp.ok()).toBeTruthy();
  return JSON.parse(body) as { access_token: string };
}

test.describe("selection clear + display title", () => {
  test("selection action-bar clears selection", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "selection-clear");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "selection-clear");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const firstCheckbox = page.locator("[data-testid^='manual-item-checkbox-']").first();
    await firstCheckbox.check();

    await expect(page.getByTestId("selection-actionbar")).toBeVisible();
    await expect(page.getByTestId("action-clear-selection")).toBeVisible();

    await page.getByTestId("action-clear-selection").click();
    await expect(page.getByTestId("selection-hint")).toBeVisible();
  });

  test("focus multi view strips [seed] markers", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "focus-title-strip");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "focus-title-strip");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const firstLabel = page.locator("[data-testid^='inbox-label-']").first();
    await expect(firstLabel).toBeVisible();
    await expect(firstLabel).not.toContainText("[seed]");
    await expect(firstLabel).not.toContainText(/\\bseed\\b/i);

    const checks = page.locator("[data-testid^='manual-item-checkbox-']");
    await expect
      .poll(() => checks.count(), { timeout: 15000 })
      .toBeGreaterThanOrEqual(2);
    const total = await checks.count();
    const pick = Math.min(6, total);
    for (let i = 0; i < pick; i += 1) {
      await checks.nth(i).check();
    }

    await page.getByTestId("action-focus").click();
    await expect(page.getByText("Массовый разбор")).toBeVisible();

    await expect(page.locator("text=/\\[seed\\]/i")).toHaveCount(0);
    await expect(page.locator("text=/\\bseed\\b/i")).toHaveCount(0);
  });
});
