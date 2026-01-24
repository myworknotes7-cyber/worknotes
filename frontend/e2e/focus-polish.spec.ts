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
  test("hides seed labels, shows tooltips, and supports hotkeys", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "focus-polish");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "focus-polish");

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

    const seedBadge = focusModal.locator(".seedBadge").first();
    await expect(seedBadge).toBeVisible();
    await expect(seedBadge).toHaveAttribute("title", /Добавлено системой/);

    await expect(focusModal.getByRole("button", { name: "Применить" })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: "Тег" })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: "Архив" })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: "Игнор" })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: "Удалить" })).toBeVisible();
    await expect(focusModal.getByRole("button", { name: "Создать правило" })).toBeVisible();

    await expect(focusModal.getByRole("button", { name: "Применить" })).toHaveAttribute("title", /Enter/);
    await expect(focusModal.getByRole("button", { name: "Тег" })).toHaveAttribute("title", /\(T\)/);
    await expect(focusModal.getByRole("button", { name: "Архив" })).toHaveAttribute("title", /\(A\)/);
    await expect(focusModal.getByRole("button", { name: "Игнор" })).toHaveAttribute("title", /\(I\)/);
    await expect(focusModal.getByRole("button", { name: "Удалить" })).toHaveAttribute("title", /\(D\)/);

    await expect(focusModal.getByText("Применить")).toHaveCount(0);
    await expect(focusModal.getByText("Тег")).toHaveCount(0);
    await expect(focusModal.getByText("Архив")).toHaveCount(0);
    await expect(focusModal.getByText("Игнор")).toHaveCount(0);
    await expect(focusModal.getByText("Удалить")).toHaveCount(0);
    await expect(focusModal.getByText("Создать правило")).toHaveCount(0);

    const titleCandidates = focusModal.locator("[data-testid^='focus-list-label-']");
    await expect(titleCandidates.filter({ hasText: /\.(pdf|png|mp3|zip)$/i }).first()).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(focusModal).toBeHidden();

    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("focus-list")).toBeVisible();

    await page.keyboard.press("I");
    await expect(focusModal).toBeHidden({ timeout: 10000 });
  });
});
