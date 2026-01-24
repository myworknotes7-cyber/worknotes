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

test.describe("focus modal cleanup", () => {
  test("no seed labels and icon-only actions", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "focus-no-remove");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "focus-no-remove");

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const checks = page.locator("[data-testid^='manual-item-checkbox-']");
    for (let i = 0; i < 6; i += 1) {
      await checks.nth(i).check();
    }

    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("focus-list")).toBeVisible();

    const focusModal = page.getByTestId("manual-focus");

    await expect(focusModal.getByText("Убрать")).toHaveCount(0);
    await expect(focusModal.getByText(/\[seed\]/i)).toHaveCount(0);
    await expect(focusModal.getByText(/backup archive/i)).toHaveCount(0);
    await expect(focusModal.getByText(/image drop/i)).toHaveCount(0);
    await expect(focusModal.getByText(/\bseed\b/i)).toHaveCount(0);

    await expect(focusModal.getByRole("button", { name: "Применить" })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: "Тег" })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: "Архив" })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: "Игнор" })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: "Удалить" })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: "Создать правило" })).toBeVisible();

    await expect(focusModal.getByText("Применить")).toHaveCount(0);
    await expect(focusModal.getByText("Тег")).toHaveCount(0);
    await expect(focusModal.getByText("Архив")).toHaveCount(0);
    await expect(focusModal.getByText("Игнор")).toHaveCount(0);
    await expect(focusModal.getByText("Удалить")).toHaveCount(0);
    await expect(focusModal.getByText("Создать правило")).toHaveCount(0);

    const titleCandidates = focusModal.locator("[data-testid^='focus-list-label-']");
    await expect(titleCandidates.filter({ hasText: /\.(pdf|png|mp3|zip)$/i }).first()).toBeVisible();
  });
});
