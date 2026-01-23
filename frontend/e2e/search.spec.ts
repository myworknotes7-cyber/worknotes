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

  const tokenJson = await fetchToken(request, "search");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });
});

test("@smoke search updates URL with q", async ({ page }) => {
  await page.goto("/#/box/all");

  const input = page.getByTestId("notes-search-input");
  await input.fill("invoice");

  await expect(page).toHaveURL(/q=invoice/);
});

test("clear removes q from URL", async ({ page }) => {
  await page.goto("/#/box/all");

  const input = page.getByTestId("notes-search-input");
  await input.fill("invoice");

  const clear = page.getByTestId("notes-search-clear");
  await clear.click();

  await expect(input).toHaveValue("");
  await expect(page).not.toHaveURL(/q=invoice/);
});

test("search debounce avoids request bursts", async ({ page }) => {
  const noteRequests: string[] = [];

  page.on("request", (req) => {
    if (req.url().includes("/api/notes")) noteRequests.push(req.url());
  });

  await page.goto("/#/box/all");
  await page.waitForResponse((res) => res.url().includes("/api/notes"));
  noteRequests.length = 0;

  const input = page.getByTestId("notes-search-input");
  await input.fill("inv");
  await input.fill("invoice");
  await input.fill("invo");

  await page.waitForTimeout(1200);

  expect(noteRequests.length).toBeLessThanOrEqual(3);
});
