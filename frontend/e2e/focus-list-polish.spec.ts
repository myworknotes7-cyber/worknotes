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

test.describe("focus list polish", () => {
  test("no checkboxes, no legacy label, no seed markers", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "focus-list-polish");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "focus-list-polish");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const checks = page.locator("[data-testid^='manual-item-checkbox-']");
    for (let i = 0; i < 6; i += 1) {
      await checks.nth(i).check();
    }

    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("focus-list")).toBeVisible();

    await expect(page.getByTestId("focus-list")).toContainText(/элементов/i);
    await expect(page.getByTestId("focus-list")).not.toContainText("Выбрано");

    const row = page.getByTestId("focus-list-row").first();
    await expect(row.getByRole("checkbox")).toHaveCount(0);

    await expect(page.locator("text=/\\[seed\\]/i")).toHaveCount(0);
  });
});
