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

test.beforeEach(async ({ page }) => {
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: "window.Telegram = window.Telegram || {}; window.Telegram.WebApp = window.Telegram.WebApp || {};",
    });
  });
});

test.skip(({ browserName }) => browserName === "firefox", "Firefox environment timeout in CI");

test("авторазбор показывает центрированное уведомление и ведет по кнопкам", async ({ page, request, browserName }) => {
  const tokenJson = await fetchToken(request, "auto-process");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  let inboxCount = 6;

  await page.route("**/api/boxes/summary", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        inbox: inboxCount,
        video: 1,
        audio: 1,
        photo: 1,
        doc: 1,
        linkfile: 0,
        archived: 2,
        deleted: 1,
      }),
    });
  });

  await page.route("**/api/domains/pinned", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        { id: 1, domain: "docs.google.com", tag_name: "Document", count: 11 },
        { id: 2, domain: "youtube.com", tag_name: "Video", count: 10 },
      ]),
    });
  });

  await page.route("**/api/inbox/auto_sort", async (route) => {
    inboxCount = 4;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        total: 4,
        applied_count: 4,
        skipped_count: 2,
        run_id: "run-1",
      }),
    });
  });

  await page.goto("/#/");

  await expect(page.getByTestId("inbox-count")).toHaveText("6");

  const autoSortButton = page.getByTestId("autosort-run");
  if (browserName === "firefox") {
    await autoSortButton.click({ force: true });
  } else {
    await autoSortButton.click();
  }

  await expect(page.getByText("Авторазбор завершён")).toBeVisible();
  await expect(page.getByText("4 заметок обработано")).toBeVisible();
  await expect(page.getByText("2 заметок не удалось")).toBeVisible();

  await page.click("text=Смотреть обработанные");
  await expect(page).toHaveURL(/\/box\/all\?q=updated:today/);

  await page.goto("/#/");
  if (browserName === "firefox") {
    await autoSortButton.click({ force: true });
  } else {
    await autoSortButton.click();
  }
  await expect(page.getByText("Авторазбор завершён")).toBeVisible();

  await page.click("text=Перейти в ручной разбор");
  await expect(page).toHaveURL(/\/process/);
});
