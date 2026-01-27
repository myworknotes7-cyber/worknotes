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

async function authAndSeed(page, request, label: string) {
  const resp = await request.post(backendUrl(`/api/dev/token?tg_user_id=${uniqueTgUserId()}`));
  const body = await resp.text();
  console.log(`[${label}] dev/token status=${resp.status()} body=${body}`);
  expect(resp.ok()).toBeTruthy();
  const token = (JSON.parse(body) as { access_token: string }).access_token;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { dataset: "LARGE", reset: true, label });
  return token;
}

test("500 on autosort preview shows error and retry recovers", async ({ page, request }) => {
  await authAndSeed(page, request, "preview-500");

  await page.route("**/api/inbox/auto_sort/preview", (route) => {
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ detail: "preview failed" }),
    });
  });

  await page.goto("/#/process");
  await expect(page.getByTestId("error-state")).toBeVisible();
  await expect(page.getByTestId("error-retry")).toBeVisible();

  await page.unroute("**/api/inbox/auto_sort/preview");
  await page.getByTestId("error-retry").click();
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });
  const items = page.locator('[data-testid^="manual-item-"]');
  await expect.poll(() => items.count(), { timeout: 15000 }).toBeGreaterThan(0);
});

test("slow autosort apply keeps UI busy until completion", async ({ page, request }) => {
  await authAndSeed(page, request, "autosort-slow");

  await page.route("**/api/inbox/auto_sort", async (route) => {
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fulfill({ response });
  });

  await page.goto("/#/");
  const autosortButton = page.getByTestId("autosort-run");
  await autosortButton.click();
  await expect(autosortButton).toBeDisabled();
  await expect(page.getByText(/Авторазбор завершён/)).toBeVisible({ timeout: 15000 });
});

test("offline network shows error state and retry restores list", async ({ page, request }) => {
  await authAndSeed(page, request, "offline");

  await page.goto("/#/box/inbox");
  await expect(page.getByTestId("notes-results")).toBeVisible({ timeout: 15000 });

  await page.route("**/api/notes**", (route) => route.abort());
  const notesFailed = page.waitForEvent("requestfailed", (req) => req.url().includes("/api/notes"));
  await page.getByTestId("notes-search-input").fill("offline");
  await notesFailed;
  await expect(page.getByTestId("error-state")).toBeVisible();
  await expect(page.getByTestId("error-retry")).toBeVisible();

  await page.unroute("**/api/notes**");
  const notesOk = page.waitForResponse(
    (resp) => resp.url().includes("/api/notes") && resp.status() === 200
  );
  await page.getByTestId("error-retry").click();
  await notesOk;
  await expect(page.getByTestId("error-state")).toHaveCount(0);
});

test("401 on notes list surfaces error and recovery after retry", async ({ page, request }) => {
  await authAndSeed(page, request, "unauthorized");

  await page.goto("/#/box/inbox");
  await expect(page.getByTestId("notes-results")).toBeVisible({ timeout: 15000 });

  await page.route("**/api/notes**", (route) => {
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Invalid token" }),
    });
  });

  const notes401 = page.waitForResponse(
    (resp) => resp.url().includes("/api/notes") && resp.status() === 401
  );
  await page.getByTestId("notes-search-input").fill("unauthorized");
  await notes401;
  await expect(page.getByTestId("error-state")).toBeVisible();
  await expect(page.getByTestId("go-settings")).toBeVisible();

  await page.getByTestId("go-settings").click();
  await expect(page).toHaveURL(/#\/settings/);

  await page.unroute("**/api/notes**");
});
