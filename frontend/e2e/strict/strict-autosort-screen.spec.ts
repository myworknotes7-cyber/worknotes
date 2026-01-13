import { expect, test } from "@playwright/test";
import { devToken, seed, setAuthToken, stubTelegramWebApp, apiSummary, apiNotesList, expectHomeMatchesApi, gotoHome, waitForSummaryResponse } from "../helpers/strict";

test.beforeEach(async ({ page }) => {
  await stubTelegramWebApp(page);
});

test("STRICT: AutoSort screen apply-all + undo keep API/UI consistent", async ({ page, request }) => {
  const token = await devToken(request, "strict-autosort");
  await setAuthToken(page, token);

  await gotoHome(page);
  await seed(request, token, true);
  const summaryAfterSeed = waitForSummaryResponse(page, "autosort-home-after-seed");\r\n  await page.reload();\r\n  await summaryAfterSeed;\r\n  await expectHomeMatchesApi(page, request, token);

  const before = await apiSummary(request, token);

  await page.goto("/#/auto-sort");
  // Wait for preview screen to render (checkbox label is stable)
  await expect(page.getByText(/РџРѕРєР°Р·С‹РІР°С‚СЊ РїСЂРѕРїСѓС‰РµРЅРЅС‹Рµ/i)).toBeVisible();

  // Click "РџСЂРёРјРµРЅРёС‚СЊ РІСЃРµ" (primary button inside header card)
  const header = page.locator(".card").filter({ hasText: "РџРѕРєР°Р·С‹РІР°С‚СЊ РїСЂРѕРїСѓС‰РµРЅРЅС‹Рµ" }).first();
  const summaryAfterApply = waitForSummaryResponse(page, "autosort-after-apply");\r\n  await header.locator("button.btnPrimary").first().click();\r\n  await summaryAfterApply;

  // Toast should appear with Undo/Details
  const toast = page.locator(".toast");
  await expect(toast).toBeVisible();

  // API sanity: inbox should not increase
  const afterApply = await apiSummary(request, token);
  expect(afterApply.inbox).toBeLessThanOrEqual(before.inbox);

  // Undo via History if run exists
  const runId = await page.evaluate(() => localStorage.getItem("lastAutoSortRunId"));
  if (runId) {
    await page.goto("/#/auto-sort?section=history");
    await expect(page.getByText(/История/i)).toBeVisible();
    const undoBtn = page.getByRole("button", { name: /Откатить последний запуск/i });
    await expect(undoBtn).toBeEnabled();
    const summaryAfterUndo = waitForSummaryResponse(page, "autosort-after-undo");
    await undoBtn.click();
    await summaryAfterUndo;
  }

  // Back home: UI counters must match API
  await gotoHome(page);
  const summaryAfterSeed = waitForSummaryResponse(page, "autosort-home-after-seed");\r\n  await page.reload();\r\n  await summaryAfterSeed;\r\n  await expectHomeMatchesApi(page, request, token);

  // Additionally: /api/notes inbox list count equals summary.inbox
  const sum = await apiSummary(request, token);
  const inbox = await apiNotesList(request, token, { box: "inbox", page: 1, page_size: 200 });
  expect((inbox.items ?? []).length).toBe(sum.inbox);
});


