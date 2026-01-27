import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeedE2E } from "./helpers/dev-seed";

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

test.describe("focus modal polish", () => {
  test("multi-focus hides seed labels and renders aggregated actions", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "focus-polish");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "focus-polish");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const checks = page.locator("[data-testid^='manual-item-checkbox-']");
    await expect
      .poll(() => checks.count(), { timeout: 15000 })
      .toBeGreaterThanOrEqual(2);
    const total = await checks.count();
    const pick = Math.min(6, total);
    for (let i = 0; i < pick; i += 1) {
      await checks.nth(i).check();
    }

    await page.getByTestId("action-focus").click();
    await expect(page.getByText("Массовый разбор")).toBeVisible();

    const focusModal = page.getByTestId("manual-focus");

    await expect(focusModal.getByText("Убрать")).toHaveCount(0);
    await expect(focusModal.getByText(/\[seed\]/i)).toHaveCount(0);
    await expect(focusModal.getByText(/backup archive/i)).toHaveCount(0);
    await expect(focusModal.getByText(/image drop/i)).toHaveCount(0);
    await expect(focusModal.getByText(/\bseed\b/i)).toHaveCount(0);

    await expect(focusModal.getByText(`Выбрано: ${pick} файлов`)).toBeVisible();
    await expect(focusModal.getByText("Действие будет применено ко всем выбранным файлам")).toBeVisible();

    await expect(focusModal.getByRole("button", { name: /Отправить в библиотеку/ })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: /Создать правило для всех/ })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: /Присвоить тег/ })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: /Игнорировать/ })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: /Удалить/ })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(focusModal).toBeHidden();

    for (let i = 0; i < pick; i += 1) {
      await checks.nth(i).check();
    }
    await page.getByTestId("action-focus").click();
    await expect(page.getByText("Массовый разбор")).toBeVisible();
  });
});
