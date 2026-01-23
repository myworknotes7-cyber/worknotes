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

test.describe("manual review modes", () => {
  test("queue mode has no selection action bar", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-review-queue");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "manual-review-queue");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    await expect(page.getByTestId("selection-actionbar")).toHaveCount(0);
    await expect(page.getByText(/Выбрано:/)).toHaveCount(0);
  });

  test("selection action bar appears and focus stays enabled on multi-select", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-review-selection");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    const seed = await devSeedE2E(request, token, "manual-review-selection");
    expect(seed.manual_queue.ids.length).toBeGreaterThanOrEqual(2);

    const [firstId, secondId] = seed.manual_queue.ids;

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    await page.getByTestId(`manual-item-checkbox-${firstId}`).check();
    await expect(page.getByTestId("selection-actionbar")).toBeVisible();
    await expect(page.getByTestId("action-focus")).toBeEnabled();

    await page.getByTestId(`manual-item-checkbox-${secondId}`).check();
    await expect(page.getByTestId("action-focus")).toBeEnabled();
  });

  test("selection toolbar uses Cyrillic and sits below search", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-review-toolbar");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    const seed = await devSeedE2E(request, token, "manual-review-toolbar");
    expect(seed.manual_queue.ids.length).toBeGreaterThanOrEqual(2);
    const [firstId, secondId] = seed.manual_queue.ids;

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    await page.getByTestId(`manual-item-checkbox-${firstId}`).check();
    await page.getByTestId(`manual-item-checkbox-${secondId}`).check();

    const selectionCount = page.getByTestId("selection-count");
    await expect(selectionCount).toContainText("Выбрано");

    const searchBox = await page.getByTestId("manual-search").boundingBox();
    const toolbarBox = await page.getByTestId("selection-toolbar").boundingBox();
    expect(searchBox).toBeTruthy();
    expect(toolbarBox).toBeTruthy();
    expect(toolbarBox!.y).toBeGreaterThanOrEqual(searchBox!.y + searchBox!.height);
  });

  test("select-all toggles selection back to queue mode", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-review-selectall");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    const seed = await devSeedE2E(request, token, "manual-review-selectall");
    expect(seed.manual_queue.ids.length).toBeGreaterThanOrEqual(1);
    const [firstId] = seed.manual_queue.ids;

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    await page.getByTestId(`manual-item-checkbox-${firstId}`).check();
    await page.getByTestId("action-selectall").click();
    await expect(page.getByTestId("selection-actionbar")).toBeVisible();

    await page.getByTestId("action-selectall").click();
    await expect(page.getByTestId("selection-actionbar")).toHaveCount(0);
  });

  test("focus layout threshold: 5 => player, 6 => list", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-review-focus");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    const seed = await devSeedE2E(request, token, "manual-review-focus");
    expect(seed.manual_queue.ids.length).toBeGreaterThanOrEqual(6);
    const ids = seed.manual_queue.ids;

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    for (const id of ids.slice(0, 5)) {
      await page.getByTestId(`manual-item-checkbox-${id}`).check();
    }
    await page.getByTestId(`manual-item-${ids[0]}`).click();
    await expect(page.getByTestId("focus-player")).toBeVisible();
    await page.getByTestId("manual-focus-close").click();

    await page.getByTestId("action-selectall").click();
    await page.getByTestId("action-selectall").click();

    for (const id of ids.slice(0, 6)) {
      await page.getByTestId(`manual-item-checkbox-${id}`).check();
    }
    await page.getByTestId(`manual-item-${ids[0]}`).click();
    await expect(page.getByTestId("focus-list")).toBeVisible();
  });
});
