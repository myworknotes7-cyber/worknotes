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

async function fetchToken(request) {
  const resp = await request.post(backendUrl(`/api/dev/token?tg_user_id=${uniqueTgUserId()}`));
  expect(resp.ok()).toBeTruthy();
  return (await resp.json()) as { access_token: string };
}

async function countFromTestId(page, testId: string, selector?: string): Promise<number> {
  const base = page.getByTestId(testId);
  const target = selector ? base.locator(selector) : base;
  const text = await target.innerText();
  const match = text.match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

test("purge deleted removes notes from trash", async ({ page, request }) => {
  const { access_token } = await fetchToken(request);
  const headers = { Authorization: `Bearer ${access_token}` };

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token: access_token });

  // seed
  await devSeed(request, access_token, { reset: true, label: "purge-deleted" });

  // delete one inbox note via API
  const listResp = await request.get(backendUrl("/api/notes?box=inbox&page=1&page_size=1"), { headers });
  expect(listResp.ok()).toBeTruthy();
  const noteId = (await listResp.json()).items[0].id as number;
  const delResp = await request.delete(backendUrl(`/api/notes/${noteId}`), { headers });
  expect(delResp.ok()).toBeTruthy();

  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();

  await expect
    .poll(async () => {
      const resp = await request.get(backendUrl("/api/boxes/summary"), { headers });
      const json = await resp.json();
      return Number(json.deleted ?? 0);
    }, { timeout: 15000 })
    .toBeGreaterThan(0);

  await expect
    .poll(async () => {
      const deleted = await countFromTestId(page, "tile-deleted");
      return deleted;
    }, { timeout: 15000 })
    .toBeGreaterThan(0);

  // open settings and purge
  await page.getByTestId("settings-open").click();
  await page.getByRole("menuitem", { name: /Настройки/ }).click();
  await expect(page).toHaveURL(/#\/settings/);

  const purgeRespPromise = page.waitForResponse((resp) =>
    resp.url().includes("/api/me/purge_deleted") && resp.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Очистить корзину" }).click();
  const purgeResp = await purgeRespPromise;
  expect(purgeResp.ok()).toBeTruthy();

  await expect
    .poll(async () => {
      const resp = await request.get(backendUrl("/api/boxes/summary"), { headers });
      const json = await resp.json();
      return Number(json.deleted ?? 0);
    }, { timeout: 15000 })
    .toBe(0);

  // back to home and ensure deleted count is 0
  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();
  await expect
    .poll(async () => {
      const deleted = await countFromTestId(page, "tile-deleted");
      return deleted;
    }, { timeout: 15000 })
    .toBe(0);
});
