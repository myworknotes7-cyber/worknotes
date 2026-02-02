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

test("focus mode opens from list and ignore updates list", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-focus");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "manual-focus" });

  await page.goto("/#/process");

  const firstItem = page.getByTestId(/manual-item-\d+$/).first();
  await expect(firstItem).toBeVisible();
  const testId = await firstItem.getAttribute("data-testid");
  expect(testId).toBeTruthy();
  const noteId = (testId ?? "").replace("manual-item-", "");

  await page.getByTestId(`manual-item-checkbox-${noteId}`).check();
  await expect(page.getByTestId("selection-toolbar")).toBeVisible();
  await page.getByTestId("action-focus").click();
  await expect(page.getByTestId("manual-focus")).toBeVisible();
  await expect(page.getByTestId("manual-focus-ignore")).toBeVisible();

  await page.getByTestId("manual-focus-ignore").click();

  await expect(page.getByTestId("manual-focus")).toHaveCount(0);
  await expect(page.getByTestId(`manual-item-${noteId}`)).toHaveCount(0);
});
