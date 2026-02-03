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

test.describe("image viewer", () => {
  test("opens image in focus and modal", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "image-viewer");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    const seed = await devSeedE2E(request, token, "image-viewer");
    const photoId = seed.manual_queue.photo_id;

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    await expect(page.getByTestId(`manual-item-${photoId}`)).toBeVisible({ timeout: 15000 });
    await page.getByTestId(`manual-item-checkbox-${photoId}`).check();
    await expect(page.getByTestId("selection-toolbar")).toBeVisible();

    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("manual-focus")).toBeVisible();

    const viewer = page.getByTestId("focus-image-viewer");
    await expect(viewer).toBeVisible();

    const img = viewer.locator("img");
    await expect(img).toHaveAttribute("src", `/api/files/${photoId}/download`);

    await viewer.getByRole("button", { name: "Открыть изображение" }).click();
    await expect(page.getByTestId("image-viewer-modal")).toBeVisible();
    await expect(page.getByTestId("image-viewer-modal").locator("img")).toHaveAttribute(
      "src",
      `/api/files/${photoId}/download`
    );
  });

  test("opens inline preview in multi focus", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "image-multi-inline");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    const seed = await devSeedE2E(request, token, "image-multi-inline");
    const photoId = seed.manual_queue.photo_id;
    const otherId = seed.manual_queue.primary_id;

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    await expect(page.getByTestId(`manual-item-${photoId}`)).toBeVisible({ timeout: 15000 });
    await page.getByTestId(`manual-item-checkbox-${photoId}`).check();
    await expect(page.getByTestId(`manual-item-${otherId}`)).toBeVisible({ timeout: 15000 });
    await page.getByTestId(`manual-item-checkbox-${otherId}`).check();

    await expect(page.getByTestId("selection-toolbar")).toBeVisible();
    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("manual-focus")).toBeVisible();

    await expect(page.getByTestId(`focus-selected-item-${photoId}`)).toBeVisible();
    await page.getByTestId(`focus-selected-item-${photoId}`).click();

    const inline = page.getByTestId(`focus-inline-image-${photoId}`);
    await expect(inline).toBeVisible();
    await expect(inline.locator("img")).toHaveAttribute("src", `/api/files/${photoId}/download`);
  });
});
