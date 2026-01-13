import { expect, test } from "@playwright/test";
import { devToken, seed, setAuthToken, stubTelegramWebApp, apiSummary, apiNotesList, expectHomeMatchesApi, gotoHome } from "../helpers/strict";

test.beforeEach(async ({ page }) => {
  await stubTelegramWebApp(page);
});

test("STRICT: AutoSort screen apply-all + undo keep API/UI consistent", async ({ page, request }) => {
  const token = await devToken(request, "strict-autosort");
  await setAuthToken(page, token);

  await gotoHome(page);
  await seed(request, token, true);
  await page.reload();
  await expectHomeMatchesApi(page, request, token);

  const before = await apiSummary(request, token);

  await page.goto("/#/auto-sort");
  // Wait for preview screen to render (checkbox label is stable)
  await expect(page.getByText(/Показывать пропущенные/i)).toBeVisible();

  // Click "Применить все" (primary button inside header card)
  const header = page.locator(".card").filter({ hasText: "Показывать пропущенные" }).first();
  await header.locator("button.btnPrimary").first().click();

  // Toast should appear with Undo/Details
  const toast = page.locator(".toast");
  await expect(toast).toBeVisible();

  // API sanity: inbox should not increase
  const afterApply = await apiSummary(request, token);
  expect(afterApply.inbox).toBeLessThanOrEqual(before.inbox);

  // Undo from toast if enabled
  const undoBtn = toast.getByRole("button", { name: "Undo" });
  const runId = await page.evaluate(() => localStorage.getItem("lastAutoSortRunId"));
  if (runId) {
    await expect(undoBtn).toBeEnabled();
    await undoBtn.click();
    await expect(toast).toContainText(/Откат/i);
  } else {
    await expect(undoBtn).toBeDisabled();
  }

  // Back home: UI counters must match API
  await gotoHome(page);
  await page.reload();
  await expectHomeMatchesApi(page, request, token);

  // Additionally: /api/notes inbox list count equals summary.inbox
  const sum = await apiSummary(request, token);
  const inbox = await apiNotesList(request, token, { box: "inbox", page: 1, page_size: 200 });
  expect((inbox.items ?? []).length).toBe(sum.inbox);
});
