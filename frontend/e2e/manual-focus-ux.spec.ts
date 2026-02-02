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

test.describe("manual focus ux", () => {
  test("single focus opens with required header and actions", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-focus-single");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeed(request, token, { reset: true, label: "manual-focus-single" });

    await page.goto("/#/process");

    const firstItem = page.getByTestId(/manual-item-\d+$/).first();
    await expect(firstItem).toBeVisible();
    const testId = await firstItem.getAttribute("data-testid");
    expect(testId).toBeTruthy();
    const noteId = (testId ?? "").replace("manual-item-", "");

    await page.getByTestId(`manual-item-checkbox-${noteId}`).check();
    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("manual-focus")).toBeVisible();

    await expect(page.getByTestId("manual-focus-resolve")).toBeVisible();
    await expect(page.getByTestId("focus-create-rule")).toBeVisible();
    await expect(page.getByTestId("manual-focus-tag")).toBeVisible();
    await expect(page.getByTestId("manual-focus-ignore")).toBeVisible();
    await expect(page.getByTestId("manual-focus-delete")).toBeVisible();

    await page.getByTestId("manual-focus-ignore").click();

    await expect(page.getByTestId("manual-focus")).toHaveCount(0);
    await expect(page.getByTestId(`manual-item-${noteId}`)).toHaveCount(0);
  });

  test("multi focus shows aggregated UI and confirm on delete", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-focus-multi");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeed(request, token, { reset: true, label: "manual-focus-multi" });

    await page.goto("/#/process");

    const items = page.locator("[data-testid^='manual-item-checkbox-']");
    await expect(items.first()).toBeVisible();

    for (let i = 0; i < 3; i += 1) {
      await items.nth(i).check();
    }

    await page.getByTestId("action-focus").click();

    await expect(page.getByText("Массовый разбор")).toBeVisible();
    await expect(page.getByText(/Выбрано: 3 файлов/)).toBeVisible();
    await expect(page.getByText(/Действие будет применено ко всем выбранным (файлам|заметкам)/)).toBeVisible();
    await expect(page.getByTestId("focus-file-name")).toHaveCount(0);

    await page.getByTestId("manual-focus-bulk-delete").click();
    await expect(page.getByTestId("manual-confirm-delete")).toBeVisible();
    const confirmNotice = page
      .getByTestId("manual-confirm-delete")
      .getByText(/Действие будет применено ко всем выбранным (файлам|заметкам)/);
    if (await confirmNotice.count()) {
      await expect(confirmNotice).toBeVisible();
    }

    await page.getByTestId("manual-confirm-delete-yes").click();

    await expect(page.getByTestId("manual-focus")).toHaveCount(0);
    await expect(page.getByTestId("selection-toolbar")).toBeVisible();
    await expect(page.getByTestId("selection-hint")).toBeVisible();
  });

  test("multi focus selection editing switches modes and closes on empty", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "manual-focus-edit");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeed(request, token, { reset: true, label: "manual-focus-edit" });

    await page.goto("/#/process");

    const items = page.locator("[data-testid^='manual-item-checkbox-']");
    await expect(items.first()).toBeVisible();

    for (let i = 0; i < 3; i += 1) {
      await items.nth(i).check();
    }

    await page.getByTestId("action-focus").click();
    await expect(page.getByText("Массовый разбор")).toBeVisible();
    await expect(page.getByText(/Выбрано: 3 файлов/)).toBeVisible();

    const focusChecks = page.getByTestId("focus-selected-list").locator("input[type='checkbox']");
    await expect(focusChecks).toHaveCount(3);
    await page.getByTestId(/focus-selected-item-/).first().click({ force: true });
    await expect(page.getByTestId("focus-subtitle")).toHaveText(/Выбрано: 2 файлов/);

    await page.getByTestId(/focus-selected-item-/).first().click({ force: true });
    await expect(page.getByTestId("manual-focus-resolve")).toBeVisible();

    await page.getByTestId("manual-focus-close").click();
    await expect(page.getByTestId("manual-focus")).toHaveCount(0);
    await expect(page.getByTestId("selection-hint")).toBeVisible();
  });
});
