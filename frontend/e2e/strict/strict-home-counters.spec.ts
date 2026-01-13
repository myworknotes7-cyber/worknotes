import { expect, test } from "@playwright/test";
import { devToken, seed, setAuthToken, stubTelegramWebApp, apiSummary, expectHomeMatchesApi, expectDelta, gotoHome, waitForSummaryResponse } from "../helpers/strict";

test.beforeEach(async ({ page }) => {
  await stubTelegramWebApp(page);
});

test("STRICT: Home tiles match /api/boxes/summary; quick autosort + undo keep counters consistent", async ({ page, request }) => {
  const token = await devToken(request, "strict-home");
  await setAuthToken(page, token);

  await gotoHome(page);
  await seed(request, token, true);

  const summaryAfterSeed = waitForSummaryResponse(page, "home-after-seed");\r\n  await page.reload();\r\n  await summaryAfterSeed;\r\n  await expectHomeMatchesApi(page, request, token);

  const before = await apiSummary(request, token);

  // Quick autosort (main split button)
  const runBtn = page.getByTestId("autosort-run");\r\n  const summaryAfterAuto = waitForSummaryResponse(page, "home-after-autosort");\r\n  await runBtn.click();\r\n  await summaryAfterAuto;

  const toast = page.locator(".toast");
  await expect(toast).toBeVisible();

  // Allow both outcomes: applied 0 or >0. In both cases counters must stay consistent with API.
  // Wait for any async refreshes on Home.
  await page.waitForTimeout(300);
  await expectHomeMatchesApi(page, request, token);

  const afterApply = await apiSummary(request, token);

  // If something was applied, inbox should not increase.
  expect(afterApply.inbox).toBeLessThanOrEqual(before.inbox);

  // If localStorage has lastAutoSortRunId, undo from toast should be enabled.
  const runId = await page.evaluate(() => localStorage.getItem("lastAutoSortRunId"));
  const undoBtn = toast.getByRole("button", { name: "Undo" });
  if (runId) {
    await expect(undoBtn).toBeEnabled();

    const summaryAfterUndo = waitForSummaryResponse(page, "home-after-undo");

    await undoBtn.click();\r\n    await summaryAfterUndo;
    await expect(toast).toContainText(/Откат выполнен/i);

    await page.waitForTimeout(300);
    await expectHomeMatchesApi(page, request, token);

    const afterUndo = await apiSummary(request, token);
    // Undo should not reduce inbox further; usually restores it, but allow no-op if nothing applied.
    expect(afterUndo.inbox).toBeGreaterThanOrEqual(afterApply.inbox);

    const runIdAfter = await page.evaluate(() => localStorage.getItem("lastAutoSortRunId"));
    expect(runIdAfter).toBeNull();
  } else {
    await expect(undoBtn).toBeDisabled();
  }

  // Sanity: still matches API at the end
  await expectHomeMatchesApi(page, request, token);
});


