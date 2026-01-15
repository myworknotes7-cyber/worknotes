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

async function fetchToken(request, label: string) {
  const resp = await request.post(backendUrl(`/api/dev/token?tg_user_id=${uniqueTgUserId()}`));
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

  await devSeed(request, token, { reset: true, label: "home" });

  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();
  return token;
}

test("home autosort button shows toast and undo", async ({ page, request }) => {
  await authAndSeed(page, request);

  await page.route("**/api/inbox/auto_sort", async (route) => {
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fulfill({ response });
  });

  const mainButton = page.getByTestId("autosort-run");
  const autoSortReq = page.waitForRequest(
    (req) => req.url().includes("/api/inbox/auto_sort") && req.method() === "POST"
  );
  const autoSortResp = page.waitForResponse(
    (resp) => resp.url().includes("/api/inbox/auto_sort") && resp.status() === 200
  );
  await mainButton.click();
  await autoSortReq;
  await autoSortResp;

  const toast = page.getByTestId("toast");
  await expect(toast).toBeVisible();
  const undoButton = page.getByTestId("toast-undo");

  const runId = await page.evaluate(() => localStorage.getItem("lastAutoSortRunId"));
  if (runId) {
    await expect(undoButton).toBeEnabled();
    const undoReqPromise = page.waitForRequest(
      (req) => req.url().includes("/api/inbox/auto_sort/undo") && req.method() === "POST"
    );
    const undoRespPromise = page.waitForResponse(
      (resp) => resp.url().includes("/api/inbox/auto_sort/undo") && resp.status() === 200
    );
    await undoButton.click();
    const undoReq = await undoReqPromise;
    await undoRespPromise;
    const undoPayload = JSON.parse(undoReq.postData() || "{}");
    expect(undoPayload.run_id).toBe(runId);

    await expect
      .poll(async () => page.evaluate(() => localStorage.getItem("lastAutoSortRunId")))
      .toBeNull();
  } else {
    await expect(undoButton).toBeDisabled();
  }
});
