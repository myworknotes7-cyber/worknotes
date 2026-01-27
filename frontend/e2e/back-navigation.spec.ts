import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";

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

test.beforeEach(async ({ page, request }) => {
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: "window.Telegram = window.Telegram || {}; window.Telegram.WebApp = window.Telegram.WebApp || {};",
    });
  });

  const tokenJson = await fetchToken(request, "back-nav");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await page.addInitScript(() => {
    const calls: string[] = [];
    const log = (entry: string) => {
      calls.push(entry);
      // Console logging helps debug Telegram BackButton usage in test runs.
      console.log(`[tg.BackButton] ${entry}`);
    };
    const backButton = {
      _handler: null as null | (() => void),
      __isMock: true,
      show() {
        log("show");
      },
      hide() {
        log("hide");
      },
      onClick(cb: () => void) {
        log("onClick");
        this._handler = cb;
      },
      offClick(cb: () => void) {
        log("offClick");
        if (this._handler === cb) this._handler = null;
      },
    };

    if (!window.Telegram) window.Telegram = {};
    if (!window.Telegram.WebApp) window.Telegram.WebApp = {};
    window.Telegram.WebApp.BackButton = backButton;
    (window as any).__bbCalls = calls;
  });
});

test("back from photo card returns to Home and BackButton show/hide is called", async ({ page }) => {
  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();

  await page.goto("/#/box/photo");
  await expect(page).toHaveURL(/#\/box\/photo/);
  await expect.poll(async () => {
    return await page.evaluate(() => (window as any).__bbCalls || []);
  }).toContain("show");

  await page.getByRole("button", { name: "Назад" }).click();
  await expect(page.getByTestId("tile-inbox")).toBeVisible();

  await expect.poll(async () => {
    return await page.evaluate(() => (window as any).__bbCalls || []);
  }).toContain("hide");
});

test("direct /box/photo opens and back returns to /", async ({ page }) => {
  await page.goto("/#/box/photo");
  await expect(page).toHaveURL(/#\/box\/photo/);

  await page.getByRole("button", { name: "Назад" }).click();
  await expect(page).toHaveURL(/#\/$/);
});

test("back button on /pro returns to /", async ({ page }) => {
  await page.goto("/#/pro");
  await page.getByRole("button", { name: "Назад" }).click();
  await expect(page).toHaveURL(/#\/$/);
});
