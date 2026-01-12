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

async function countFromTestId(page, testId: string, selector?: string): Promise<number> {
  const base = page.getByTestId(testId);
  const target = selector ? base.locator(selector) : base;
  const text = await target.innerText();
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
  await expect(page.getByTestId("tile-inbox")).toBeVisible();

  const seedResp = await request.post("/api/dev/seed?reset=1", {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(seedResp.ok()).toBeTruthy();

  await page.reload();
  await expect(page.getByTestId("tile-inbox")).toBeVisible();

  const inboxBefore = await countFromTestId(page, "tile-inbox", ".tileCount");
  const videoBefore = await countFromTestId(page, "tile-video", ".tileCount");
  const audioBefore = await countFromTestId(page, "tile-audio", ".tileCount");
  const photoBefore = await countFromTestId(page, "tile-photo", ".tileCount");
  const docBefore = await countFromTestId(page, "tile-doc", ".tileCount");
  const linkfileBefore = await countFromTestId(page, "tile-linkfile", ".tileCount");
  const archivedBefore = await countFromTestId(page, "tile-archived");
  const deletedBefore = await countFromTestId(page, "tile-deleted");

  expect(inboxBefore).toBeGreaterThanOrEqual(0);
  expect(videoBefore).toBeGreaterThanOrEqual(0);
  expect(photoBefore).toBeGreaterThanOrEqual(0);
  expect(docBefore).toBeGreaterThanOrEqual(0);
  expect(archivedBefore).toBeGreaterThanOrEqual(0);
  expect(deletedBefore).toBeGreaterThanOrEqual(0);

  await page.getByTestId("autosort-run").click();

  let inboxAfter = await countFromTestId(page, "tile-inbox", ".tileCount");
  if (inboxBefore > 7) {
    await expect
      .poll(async () => {
        inboxAfter = await countFromTestId(page, "tile-inbox", ".tileCount");
        return inboxAfter;
      })
      .toBeLessThan(inboxBefore - 7);
  }

  const videoAfter = await countFromTestId(page, "tile-video", ".tileCount");
  const audioAfter = await countFromTestId(page, "tile-audio", ".tileCount");
  const photoAfter = await countFromTestId(page, "tile-photo", ".tileCount");
  const docAfter = await countFromTestId(page, "tile-doc", ".tileCount");
  const linkfileAfter = await countFromTestId(page, "tile-linkfile", ".tileCount");

  const grew =
    videoAfter > videoBefore ||
    audioAfter > audioBefore ||
    photoAfter > photoBefore ||
    docAfter > docBefore ||
    linkfileAfter > linkfileBefore;

  expect(grew).toBeTruthy();
  expect(inboxAfter).toBeGreaterThanOrEqual(0);
});
