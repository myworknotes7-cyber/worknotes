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

function uniqueTgUserId(): number {
  return Date.now() + Math.floor(Math.random() * 1000);
}

async function fetchToken(request, label: string) {
  const resp = await request.post(`/api/dev/token?tg_user_id=${uniqueTgUserId()}`);
  const body = await resp.text();
  console.log(`[${label}] dev/token status=${resp.status()} body=${body}`);
  expect(resp.ok()).toBeTruthy();
  return JSON.parse(body) as { access_token: string };
}

async function authAndSeed(page, request) {
  const tokenJson = await fetchToken(request, "home");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  const seedResp = await request.post("/api/dev/seed?reset=1", {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(seedResp.ok()).toBeTruthy();

  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();
  return token;
}

test("home autosort split button + toast + undo + navigation", async ({ page, request }) => {
  await authAndSeed(page, request);

  const caret = page.getByRole("button", { name: "Открыть меню авторазбора" });
  await caret.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("menuitem", { name: "Предпросмотр" }).click();
  await expect(page).toHaveURL(/#\/auto-sort/);

  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();
  await caret.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("menuitem", { name: "История / Undo last run" }).click();
  await expect(page).toHaveURL(/#\/auto-sort\?section=history/);

  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();

  await page.route("**/api/inbox/auto_sort", async (route) => {
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fulfill({ response });
  });

  const mainButton = page.getByTestId("autosort-run");
  const autoSortReq = page.waitForRequest((req) => req.url().includes("/api/inbox/auto_sort") && req.method() === "POST");
  const autoSortResp = page.waitForResponse((resp) => resp.url().includes("/api/inbox/auto_sort") && resp.status() === 200);
  await mainButton.click();
  await autoSortReq;

  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(mainButton).toHaveText("Разбираю…");
  await expect(mainButton).toBeDisabled();
  await expect(caret).toBeDisabled();

  await autoSortResp;
  await expect(mainButton).toHaveText("Авторазобрать сейчас");
  await expect(mainButton).toBeEnabled();
  await expect(caret).toBeEnabled();

  const toast = page.locator(".toast");
  await expect(toast).toBeVisible();
  await expect(toast).toContainText("Применено к");
  const undoButton = toast.getByRole("button", { name: "Undo" });
  const detailsButton = toast.getByRole("button", { name: "Details" });
  await expect(detailsButton).toBeEnabled();
  const runId = await page.evaluate(() => localStorage.getItem("lastAutoSortRunId"));

  if (runId) {
    await expect(undoButton).toBeEnabled();
    const undoReqPromise = page.waitForRequest((req) => req.url().includes("/api/inbox/auto_sort/undo") && req.method() === "POST");
    await undoButton.click();
    const undoReq = await undoReqPromise;
    const undoPayload = JSON.parse(undoReq.postData() || "{}");
    expect(undoPayload.run_id).toBe(runId);

    await expect(toast).toContainText("Откат выполнен.");
    const runIdAfter = await page.evaluate(() => localStorage.getItem("lastAutoSortRunId"));
    expect(runIdAfter).toBeNull();
  } else {
    await expect(undoButton).toBeDisabled();
    const runIdAfter = await page.evaluate(() => localStorage.getItem("lastAutoSortRunId"));
    expect(runIdAfter).toBeNull();
  }

  await detailsButton.click();
  await expect(page).toHaveURL(/#\/auto-sort/);
});
