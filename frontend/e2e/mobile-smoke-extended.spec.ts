import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeedE2E } from "./helpers/dev-seed";

test.describe.skip("@mobile @smoke @skeleton mobile flows", () => {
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

  test("bulk selection then clear selection", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "mobile-bulk-selection");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "mobile-bulk-selection");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    // TODO: ensure we select 10+ visible items (seed or extend to LARGE dataset if needed).
    const items = page.locator('[data-testid^="manual-item-"]');
    const count = await items.count();
    const max = Math.min(10, count);

    for (let i = 0; i < max; i += 1) {
      const id = (await items.nth(i).getAttribute("data-testid"))!.replace("manual-item-", "");
      await page.getByTestId(`manual-item-checkbox-${id}`).check();
    }

    await expect(page.getByTestId("selection-count")).toBeVisible();
    await page.getByTestId("action-clear-selection").click();
    await expect(page.getByTestId("selection-hint")).toBeVisible();
  });

  test("focus next/prev navigation and back", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "mobile-focus-nav");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "mobile-focus-nav");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const firstItem = page.locator('[data-testid^="manual-item-"]').first();
    const id = (await firstItem.getAttribute("data-testid"))!.replace("manual-item-", "");

    await page.getByTestId(`manual-item-checkbox-${id}`).check();
    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("manual-focus")).toBeVisible();

    // TODO: add explicit next/prev actions when UX contract is clarified.
    // Example: click "Next" and "Prev" controls and assert focus title changes.

    await page.getByTestId("manual-focus-close").click();
    await expect(page.getByTestId("manual-focus")).toBeHidden();
  });
});
