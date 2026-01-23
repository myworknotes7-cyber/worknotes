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

test.describe("focus modal cleanup", () => {
  test("no remove button and no seed labels", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "focus-no-remove");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "focus-no-remove");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const checks = page.locator("[data-testid^='manual-item-checkbox-']");
    for (let i = 0; i < 6; i += 1) {
      await checks.nth(i).check();
    }

    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("focus-list")).toBeVisible();

    await expect(page.getByText("Убрать")).toHaveCount(0);
    await expect(page.locator("text=/seed/i")).toHaveCount(0);
    await expect(page.locator("text=/Image drop/i")).toHaveCount(0);
    await expect(page.locator("text=/Backup archive/i")).toHaveCount(0);
  });
});
