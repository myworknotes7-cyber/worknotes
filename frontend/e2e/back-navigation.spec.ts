import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: "window.Telegram = window.Telegram || {}; window.Telegram.WebApp = window.Telegram.WebApp || {};",
    });
  });

  await page.addInitScript(() => {
    const calls = [];
    const log = (entry) => {
      calls.push(entry);
      // Console logging helps debug Telegram BackButton usage in test runs.
      console.log(`[tg.BackButton] ${entry}`);
    };
    const backButton = {
      _handler: null,
      __isMock: true,
      show() {
        log("show");
      },
      hide() {
        log("hide");
      },
      onClick(cb) {
        log("onClick");
        this._handler = cb;
      },
      offClick(cb) {
        log("offClick");
        if (this._handler === cb) this._handler = null;
      },
    };

    if (!window.Telegram) window.Telegram = {};
    if (!window.Telegram.WebApp) window.Telegram.WebApp = {};
    window.Telegram.WebApp.BackButton = backButton;
    window.__bbCalls = calls;
  });
});

test("back from Фото card returns to Home and BackButton show/hide is called", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: /Фото/ }).click();
  await expect(page.getByRole("heading", { name: "Фото" })).toBeVisible();
  await expect.poll(async () => {
    return await page.evaluate(() => window.__bbCalls || []);
  }).toContain("show");

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("button", { name: /Фото/ })).toBeVisible();

  await expect.poll(async () => {
    return await page.evaluate(() => window.__bbCalls || []);
  }).toContain("hide");
});

test("direct /box/photo opens and back returns to /", async ({ page }) => {
  await page.goto("/#/box/photo");
  await expect(page.getByRole("heading", { name: "Фото" })).toBeVisible();

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/#\/$/);
});

test("close button on /pro returns to /", async ({ page }) => {
  await page.goto("/#/pro");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(/#\/$/);
});
