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

test.describe("manual selection toolbar", () => {
  test("empty state shows hint only", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-toolbar-empty");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "manual-toolbar-empty");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    await expect(page.getByTestId("selection-toolbar")).toBeVisible();
    await expect(page.getByTestId("selection-hint")).toBeVisible();

    await expect(page.getByTestId("action-focus")).toHaveCount(0);
    await expect(page.getByTestId("selection-tag")).toHaveCount(0);
    await expect(page.getByTestId("selection-archive")).toHaveCount(0);
    await expect(page.getByTestId("selection-ignore")).toHaveCount(0);
    await expect(page.getByTestId("selection-delete")).toHaveCount(0);
    await expect(page.getByTestId("action-clear-selection")).toHaveCount(0);
    await expect(page.getByTestId("action-selectall")).toHaveCount(0);
  });

  test("active state shows icons and count", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-toolbar-active");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    const seed = await devSeedE2E(request, token, "manual-toolbar-active");
    expect(seed.manual_queue.ids.length).toBeGreaterThanOrEqual(1);

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const [firstId] = seed.manual_queue.ids;
    await page.getByTestId(`manual-item-checkbox-${firstId}`).check();

    await expect(page.getByTestId("selection-hint")).toHaveCount(0);
    await expect(page.getByTestId("selection-count")).toContainText(/Выбрано:\s*1/);
    await expect(page.getByTestId("action-focus")).toBeVisible();
    await expect(page.getByTestId("selection-tag")).toBeVisible();
    await expect(page.getByTestId("selection-archive")).toBeVisible();
    await expect(page.getByTestId("selection-ignore")).toBeVisible();
    await expect(page.getByTestId("selection-delete")).toBeVisible();
  });
});
