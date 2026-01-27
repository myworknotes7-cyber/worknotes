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

test("delete all data removes all notes counters", async ({ page, request }) => {
  const { access_token } = await fetchToken(request);

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token: access_token });

  // seed
  await devSeed(request, access_token, { reset: true, label: "delete-all" });

  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();

  // open settings
  await page.getByTestId("settings-open").click();
  await page.getByRole("menuitem", { name: /Настройки/ }).click();
  await expect(page).toHaveURL(/#\/settings/);

  const deleteRespPromise = page.waitForResponse((resp) =>
    resp.url().includes("/api/me/delete_all") && resp.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Удалить все данные" }).click();
  await page.getByRole("button", { name: "Удалить" }).click();
  const deleteResp = await deleteRespPromise;
  expect(deleteResp.ok()).toBeTruthy();

  // back to home + assert counters are zero
  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();

  await expect
    .poll(async () => {
      const inbox = await countFromTestId(page, "tile-inbox", ".tileCount");
      const video = await countFromTestId(page, "tile-video", ".tileCount");
      const audio = await countFromTestId(page, "tile-audio", ".tileCount");
      const photo = await countFromTestId(page, "tile-photo", ".tileCount");
      const doc = await countFromTestId(page, "tile-doc", ".tileCount");
      const linkfile = await countFromTestId(page, "tile-linkfile", ".tileCount");
      const archived = await countFromTestId(page, "tile-archived");
      const deleted = await countFromTestId(page, "tile-deleted");
      return inbox + video + audio + photo + doc + linkfile + archived + deleted;
    })
    .toBe(0);
});
