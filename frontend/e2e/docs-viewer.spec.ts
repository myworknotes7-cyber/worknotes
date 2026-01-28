import { test, expect } from "@playwright/test";
import { devSeedE2E } from "./helpers/dev-seed";
import { backendUrl } from "./helpers/backend-url";

function uniqueTgUserId(): number {
  return Date.now() + Math.floor(Math.random() * 1000);
}

async function authAndSeed(page, request) {
  const resp = await request.post(
    backendUrl(`/api/dev/token?tg_user_id=${uniqueTgUserId()}`)
  );
  const body = await resp.text();
  expect(resp.ok(), `[docs-viewer] dev/token failed: ${body}`).toBeTruthy();
  const token = (JSON.parse(body) as { access_token: string }).access_token;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  const seed = await devSeedE2E(request, token, "docs-viewer");
  return { token, seed };
}

test.describe("Docs Viewer", () => {
  test("PDF renders inside app", async ({ page, request }) => {
    const { seed } = await authAndSeed(page, request);
    await page.goto(`/#/docs/${seed.docs.pdf_id}`);

    const canvas = page.locator("canvas");
    await expect(canvas.first()).toBeVisible();
  });

  test("Small text is editable and autosaves", async ({ page, request }) => {
    const { seed } = await authAndSeed(page, request);
    await page.goto(`/#/docs/${seed.docs.text_id}`);

    await expect(page.getByTestId("doc-editor")).toBeVisible();
    const editor = page.locator(".cm-editor");
    await expect(editor).toBeVisible();
    await editor.click();
    await page.keyboard.type("\nДобавлено тестом");

    await expect(page.locator('[data-testid="save-status"]')).toContainText(/saved/i, { timeout: 6000 });
  });

  test("Big text is readonly with banner", async ({ page, request }) => {
    const { seed } = await authAndSeed(page, request);
    await page.goto(`/#/docs/${seed.docs.big_text_id}`);

    await expect(page.locator('[data-testid="readonly-banner"]')).toBeVisible();
    await expect(page.locator(".cm-editor")).toHaveCount(0);
  });
});
