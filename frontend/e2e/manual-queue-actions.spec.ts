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

test("Select all / clear selection", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-actions");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "manual-actions" });

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible();

  const items = page.locator('[data-testid^="manual-item-"]');
  const count = await items.count();
  test.skip(count < 1, "Need at least 1 item");

  await page.getByTestId("manual-actions-select-all").click();

  const firstId = (await items.first().getAttribute("data-testid"))!.replace("manual-item-", "");
  await expect(page.getByTestId(`manual-item-checkbox-${firstId}`)).toBeChecked();

  await page.getByTestId("manual-actions-clear-selection").click();
  await expect(page.getByTestId(`manual-item-checkbox-${firstId}`)).not.toBeChecked();
});

test("Resolve modal cancel does not trap UI", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-actions-cancel");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "manual-actions-cancel" });

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible();

  const firstItem = page.locator('[data-testid^="manual-item-"]').first();
  const id = (await firstItem.getAttribute("data-testid"))!.replace("manual-item-", "");

  await page.getByTestId(`manual-item-checkbox-${id}`).check();
  await page.getByTestId("manual-actions-resolve").click();
  await expect(page.getByTestId("resolve-modal")).toBeVisible();

  await page.getByTestId("resolve-cancel-button").click();
  await expect(page.getByTestId("resolve-modal")).toBeHidden();

  await page.getByTestId(`manual-item-checkbox-${id}`).check();
  await expect(page.getByTestId(`manual-item-checkbox-${id}`)).toBeChecked();
});
