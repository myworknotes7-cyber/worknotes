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

test("manual bulk tag adds tag indicator", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-bulk-tag");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "manual-bulk-tag" });

  await page.goto("/#/process");

  const items = page.getByTestId(/manual-item-\d+$/);
  await expect(items.first()).toBeVisible();
  const total = await items.count();
  const pickCount = Math.min(6, total);
  expect(pickCount).toBeGreaterThan(5);

  for (let i = 0; i < pickCount; i += 1) {
    const testId = await items.nth(i).getAttribute("data-testid");
    expect(testId).toBeTruthy();
    const noteId = (testId ?? "").replace("manual-item-", "");
    await page.getByTestId(`manual-item-checkbox-${noteId}`).click();
  }

  const firstSelectedId = (await items.first().getAttribute("data-testid"))!.replace("manual-item-", "");
  await page.getByTestId(`manual-item-${firstSelectedId}`).click();
  await expect(page.getByText("Массовый разбор")).toBeVisible();
  await page.getByTestId("manual-focus-bulk-tag").click();
  await expect(page.getByTestId("manual-tag-modal")).toBeVisible();

  await page.getByTestId("manual-tag-input").fill("work");
  await page.getByTestId("manual-tag-apply").click();

  await expect(page.getByTestId("toast")).toBeVisible();
  await expect(page.getByTestId("toast")).toContainText("#work");
});
