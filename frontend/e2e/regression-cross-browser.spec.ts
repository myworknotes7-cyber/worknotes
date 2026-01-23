import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeed } from "./helpers/dev-seed";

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

async function authAndSeed(page, request, label: string) {
  const tokenJson = await fetchToken(request, label);
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { dataset: "LARGE", reset: true, label });
  return token;
}

test("cross-browser critical path: home to box to manual queue", async ({ page, request }) => {
  await authAndSeed(page, request, "cross-browser");

  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();
  await expect(page.getByTestId("autosort-run")).toBeVisible();

  await page.getByTestId("tile-inbox").click();
  await expect(page).toHaveURL(/#\/box\/inbox/);
  await expect(page.getByTestId("notes-results")).toBeVisible();

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });
  const items = page.locator('[data-testid^="manual-item-"]');
  await expect.poll(() => items.count(), { timeout: 15000 }).toBeGreaterThan(0);
});
