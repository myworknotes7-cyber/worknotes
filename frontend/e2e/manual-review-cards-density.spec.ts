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

test.describe("manual review cards & density", () => {
  test("queue cards show suggestion vs no-rule and helper, no confidence", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-cards-queue");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "manual-cards-queue");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    await expect(page.getByTestId("file-status-suggestion").first()).toBeVisible();
    await expect(page.getByTestId("file-status-norule").first()).toBeVisible();
    await expect(page.getByTestId("file-helper").first()).toBeVisible();

    await expect(page.locator("text=/confidence|Уверенность|уверенн/i")).toHaveCount(0);
  });

  test("selection mode uses compact rows (no per-card buttons)", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-cards-selection");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "manual-cards-selection");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    await page.getByTestId("file-card").first().getByRole("checkbox").check();

    await expect(page.getByTestId("selection-actionbar")).toBeVisible();
    await expect(page.getByTestId("file-row").first()).toBeVisible();
    await expect(page.getByTestId("action-focus")).toBeVisible();
  });

  test("focus switches between single and multi modes", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-cards-focus");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "manual-cards-focus");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const cards = page.getByTestId("file-card");
    await expect
      .poll(() => cards.count(), { timeout: 15000 })
      .toBeGreaterThanOrEqual(1);
    await expect(cards.first()).toBeVisible();

    const checks = page.locator("[data-testid^='manual-item-checkbox-']");
    await expect
      .poll(() => checks.count(), { timeout: 15000 })
      .toBeGreaterThanOrEqual(2);
    await checks.first().check();
    await page.getByTestId("action-focus").click();
    await expect(page.getByText("Ручной разбор")).toBeVisible();
    await page.getByTestId("manual-focus-close").click();

    await checks.first().check();
    await checks.nth(1).check();
    await page.getByTestId("action-focus").click();
    await expect(page.getByText("Массовый разбор")).toBeVisible();
  });

  test("image preview only in queue mode", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-cards-thumb");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "manual-cards-thumb");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const thumbs = page.getByTestId("file-thumb");
    const thumbCount = await thumbs.count();
    if (thumbCount === 0) {
      return;
    }
    await expect(thumbs.first()).toBeVisible();

    await page.getByTestId("file-card").first().getByRole("checkbox").check();
    await expect(page.getByTestId("file-thumb")).toHaveCount(0);
  });
});
