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
  expect(resp.ok(), `[user-notes] dev/token failed: ${body}`).toBeTruthy();
  const token = (JSON.parse(body) as { access_token: string }).access_token;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  const seed = await devSeedE2E(request, token, "user-notes");
  return { token, seed };
}

test.describe("User notes + folders", () => {
  test("Create folder and note from Home", async ({ page, request }) => {
    await authAndSeed(page, request);

    await page.goto("/#/");
    await page.getByTestId("home-create-note").click();

    await page.getByTestId("user-notes-screen").waitFor();
    await page.getByRole("button", { name: "×" }).click();

    await page.getByTestId("folder-chip-create").click();
    await page.getByPlaceholder("Название папки").fill("Work");
    await page.getByRole("button", { name: "Создать" }).click();

    await page.getByTestId("create-user-note").click();
    await page.getByPlaceholder("Название (необязательно)").fill("My Work Note");
    await page.locator('[data-testid^="folder-option-"]').filter({ hasText: "Work" }).first().click();
    await page.getByRole("button", { name: "Создать" }).click();
    await page.waitForURL(/#\/docs\/\d+/, { timeout: 10000 });
    await expect(page.getByTestId("doc-editor")).toBeVisible({ timeout: 10000 });
    await page.keyboard.type("\nhello");
    await expect(page.getByTestId("save-status")).toContainText(/saved/i, { timeout: 6000 });
  });

  test("Editor hotkeys and search", async ({ page, request }) => {
    const { seed } = await authAndSeed(page, request);

    await page.goto(`/#/docs/${seed.user_docs.md_id}`);
    await expect(page.getByTestId("doc-editor")).toBeVisible();

    const editor = page.locator(".cm-content");
    await editor.click();
    await page.keyboard.type("world");
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Control+B");

    const content = await editor.innerText();
    expect(content).toContain("**");

    await page.keyboard.press("Control+F");
    await expect(page.locator(".cm-panels")).toBeVisible();
  });

  test("Folder filtering and move to none", async ({ page, request }) => {
    const { seed } = await authAndSeed(page, request);

    await page.goto("/#/my-notes");
    await page.getByTestId(`folder-chip-${seed.user_folders.work_id}`).click();

    await expect(page.getByTestId(`note-row-${seed.user_docs.md_id}`)).toBeVisible();

    await page.getByTestId(`note-menu-${seed.user_docs.md_id}`).click();
    await page.getByRole("button", { name: "Переместить" }).click();
    await page.getByTestId("move-option-none").click();

    await expect(page.getByTestId(`note-row-${seed.user_docs.md_id}`)).toHaveCount(0);
    await page.getByTestId("folder-chip-none").click();
    await expect(page.getByTestId(`note-row-${seed.user_docs.md_id}`)).toBeVisible();
  });

  test("Folders UI is not shown in inbox screens", async ({ page, request }) => {
    await authAndSeed(page, request);

    await page.goto("/#/process");
    await expect(page.locator('[data-testid="folder-chip-all"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="create-user-note"]')).toHaveCount(0);
  });
});
