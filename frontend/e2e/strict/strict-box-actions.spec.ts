import { expect, test } from "@playwright/test";
import { devToken, seed, setAuthToken, stubTelegramWebApp, apiSummary, apiNotesList, apiFindNoteById, expectHomeMatchesApi, gotoHome, waitForSummaryResponse } from "../helpers/strict";

test.beforeEach(async ({ page }) => {
  await stubTelegramWebApp(page);
});

test("STRICT: Box actions (pin, archive, delete, restore) with API verification + Home counters consistency", async ({ page, request }) => {
  const token = await devToken(request, "strict-box");
  await setAuthToken(page, token);

  await gotoHome(page);
  await seed(request, token, true);
  const summaryAfterSeed = waitForSummaryResponse(page, "box-home-after-seed");\r\n  await page.reload();\r\n  await summaryAfterSeed;\r\n  await expectHomeMatchesApi(page, request, token);

  // Pick a deterministic seeded note from 'all' by searching for "[seed]"
  const list = await apiNotesList(request, token, { box: "all", q: "[seed]", page: 1, page_size: 50 });
  const items = (list.items ?? []) as any[];
  expect(items.length).toBeGreaterThan(0);
  const noteId = items[0].id as number;

  // Navigate to box/all and open first item
  await page.goto("/#/box/all?q=%5Bseed%5D");\r\n  const results = page.getByTestId("notes-results");\r\n  await expect(results.locator(".card").first()).toBeVisible();

  // Pin toggle (UI) — rely on label in card line: "Закреплено/Не закреплено"
  await page.getByRole("button", { name: /PIN/i }).first().click().catch(async () => {
    // Fallback: click any button containing "📌" or "Закреп"
    const b = page.getByRole("button", { name: /Закреп|📌/i }).first();
    await b.click();
  });

  const afterPin = await apiFindNoteById(request, token, noteId);
  expect(afterPin.is_pinned).toBeTruthy();

  // Archive
  const beforeArchiveSummary = await apiSummary(request, token);
  await page.getByRole("button", { name: /Архив/i }).first().click();
  await expect(page.locator(".toast")).toBeVisible();
  const afterArchiveNote = await apiFindNoteById(request, token, noteId);
  expect(afterArchiveNote.status).toMatch(/archived/i);

  // Home must match API
  await gotoHome(page);
  const summaryAfterSeed = waitForSummaryResponse(page, "box-home-after-seed");\r\n  await page.reload();\r\n  await summaryAfterSeed;\r\n  await expectHomeMatchesApi(page, request, token);

  const afterArchiveSummary = await apiSummary(request, token);
  expect(afterArchiveSummary.archived).toBeGreaterThanOrEqual(beforeArchiveSummary.archived);

  // Delete from archived view, then restore from trash
  await page.goto("/#/box/archived");
  await expect(page.getByText(/архив/i)).toBeVisible();
  await page.getByRole("button", { name: /Удалить/i }).first().click();
  await expect(page.getByText(/Удалить заметку\?/i)).toBeVisible();
  await page.getByRole("button", { name: /^Удалить$/ }).click();

  const afterDelete = await apiFindNoteById(request, token, noteId);
  expect(afterDelete.status).toMatch(/deleted/i);

  await page.goto("/#/box/deleted");
  await expect(page.getByText(/корзин/i)).toBeVisible();
  await page.getByRole("button", { name: /Восстановить/i }).first().click();

  const afterRestore = await apiFindNoteById(request, token, noteId);
  expect(afterRestore.status).not.toMatch(/deleted/i);

  await gotoHome(page);
  const summaryAfterSeed = waitForSummaryResponse(page, "box-home-after-seed");\r\n  await page.reload();\r\n  await summaryAfterSeed;\r\n  await expectHomeMatchesApi(page, request, token);
});


