import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: "window.Telegram = window.Telegram || {}; window.Telegram.WebApp = window.Telegram.WebApp || {};",
    });
  });
});

async function tileCount(page, title: string): Promise<number> {
  const tile = page.locator("button.tile", { hasText: title });
  const text = await tile.locator(".tileCount").innerText();
  const match = text.match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

test("seed and autosort update Home counters", async ({ page, request }) => {
  const tokenResp = await request.post("/api/dev/token");
  expect(tokenResp.ok()).toBeTruthy();
  const tokenJson = await tokenResp.json();
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await page.goto("/#/");

  const seedResp = await request.post("/api/dev/seed?reset=1", {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(seedResp.ok()).toBeTruthy();

  await page.reload();

  const inboxBefore = await tileCount(page, "Инбокс");
  const videoBefore = await tileCount(page, "Видео");
  const audioBefore = await tileCount(page, "Аудио");
  const photoBefore = await tileCount(page, "Фото");
  const docBefore = await tileCount(page, "Документы");
  const linkfileBefore = await tileCount(page, "LinkFiles");
  const archivedBefore = await tileCount(page, "Архив");
  const deletedBefore = await tileCount(page, "Корзина");

  expect(inboxBefore).toBeGreaterThan(0);
  expect(videoBefore).toBeGreaterThan(0);
  expect(photoBefore).toBeGreaterThan(0);
  expect(docBefore).toBeGreaterThan(0);
  expect(archivedBefore).toBeGreaterThan(0);
  expect(deletedBefore).toBeGreaterThan(0);

  await page.getByRole("button", { name: /Авторазобрать сейчас/ }).click();

  let inboxAfter = 0;
  await expect
    .poll(async () => {
      inboxAfter = await tileCount(page, "Инбокс");
      return inboxAfter;
    })
    .toBeLessThan(inboxBefore - 7);

  const videoAfter = await tileCount(page, "Видео");
  const audioAfter = await tileCount(page, "Аудио");
  const photoAfter = await tileCount(page, "Фото");
  const docAfter = await tileCount(page, "Документы");
  const linkfileAfter = await tileCount(page, "LinkFiles");

  const grew =
    videoAfter > videoBefore ||
    audioAfter > audioBefore ||
    photoAfter > photoBefore ||
    docAfter > docBefore ||
    linkfileAfter > linkfileBefore;

  expect(grew).toBeTruthy();
  expect(inboxAfter).toBeGreaterThanOrEqual(0);
});
