import { expect, test } from "@playwright/test";
import { devToken, seed, setAuthToken, stubTelegramWebApp, apiSummary, expectHomeMatchesApi, gotoHome, waitForSummaryResponse } from "../helpers/strict";

test.beforeEach(async ({ page }) => {
  await stubTelegramWebApp(page);
});

test("STRICT: Settings purge_deleted + delete_all keep API/UI consistent", async ({ page, request }) => {
  const token = await devToken(request, "strict-settings");
  await setAuthToken(page, token);

  await gotoHome(page);
  await seed(request, token, true);
  await page.reload();

  await expectHomeMatchesApi(page, request, token);

  // Create at least one deleted note via API to make purge meaningful:
  const inboxNext = await request.get("/api/inbox/next", { headers: { Authorization: `Bearer ${token}` } });
  expect(inboxNext.ok()).toBeTruthy();
  const note = (await inboxNext.json())?.note;
  if (note?.id) {
    const del = await request.delete(`/api/notes/${note.id}`, { headers: { Authorization: `Bearer ${token}` } });
    expect(del.ok()).toBeTruthy();
  }

  const beforePurge = await apiSummary(request, token);

  await page.goto("/#/settings");
  await expect(page.getByText(/Настройки/i)).toBeVisible();

  // Purge deleted
  await page.getByRole("button", { name: /Очистить корзину/i }).click();
  const confirmSheet = page.locator(".sheet");
  await expect(confirmSheet).toBeVisible();
  await confirmSheet.getByRole("button", { name: /^Удалить$/ }).click();

  // Back to home and verify counters match API
  await gotoHome(page);
  await page.reload();
  await expectHomeMatchesApi(page, request, token);

  const afterPurge = await apiSummary(request, token);
  expect(afterPurge.deleted).toBe(0);
  expect(afterPurge.deleted).toBeLessThanOrEqual(beforePurge.deleted);

  // Delete all data
  await page.goto("/#/settings");
  await page.getByRole("button", { name: /Удалить все данные/i }).click();
  const confirmSheetDelete = page.locator(".sheet");
  await expect(confirmSheetDelete).toBeVisible();
  await confirmSheetDelete.getByRole("button", { name: /^Удалить$/ }).click();

  await gotoHome(page);
  await page.reload();

  const afterDeleteAll = await apiSummary(request, token);
  expect(afterDeleteAll.inbox).toBe(0);
  expect(afterDeleteAll.video).toBe(0);
  expect(afterDeleteAll.audio).toBe(0);
  expect(afterDeleteAll.photo).toBe(0);
  expect(afterDeleteAll.doc).toBe(0);
  expect(afterDeleteAll.linkfile).toBe(0);
  expect(afterDeleteAll.archived).toBe(0);
  expect(afterDeleteAll.deleted).toBe(0);

  await expectHomeMatchesApi(page, request, token);
});

