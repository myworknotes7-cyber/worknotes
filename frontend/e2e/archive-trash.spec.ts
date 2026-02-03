import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeed } from "./helpers/dev-seed";

function uniqueTgUserId(): number {
  return Date.now() + Math.floor(Math.random() * 1000);
}

test("archive and trash flows", async ({ page, request }) => {
  const resp = await request.post(backendUrl(`/api/dev/token?tg_user_id=${uniqueTgUserId()}`));
  const tokenJson = JSON.parse(await resp.text()) as { access_token: string };
  const token = tokenJson.access_token;
  const headers = { Authorization: `Bearer ${token}` };

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "archive-trash" });

  const deletedBaselineResp = await request.get(
    backendUrl("/api/notes?status=deleted&page=1&page_size=50"),
    { headers }
  );
  expect(deletedBaselineResp.ok()).toBeTruthy();
  const deletedBaselineBody = await deletedBaselineResp.json();
  const deletedBaselineCount = (deletedBaselineBody.items as Array<{ id: number }>).length;

  const listResp = await request.get(backendUrl("/api/notes?status=inbox&page=1&page_size=10"), { headers });
  expect(listResp.ok()).toBeTruthy();
  const listBody = await listResp.json();
  const items = listBody.items as Array<{ id: number; text_preview: string }>;
  const archiveItem = items.find((n) => (n.text_preview || "").trim().length > 0);
  expect(archiveItem).toBeTruthy();
  const archiveId = archiveItem!.id;

  const deleteItem = items.find((n) => n.id !== archiveId && (n.text_preview || "").trim().length > 0);
  expect(deleteItem).toBeTruthy();
  const deleteId = deleteItem!.id;

  const purgeItem = items.find((n) => n.id !== archiveId && n.id !== deleteId);
  expect(purgeItem).toBeTruthy();
  const purgeId = purgeItem!.id;

  await request.post(backendUrl(`/api/notes/${archiveId}/archive`), { headers });
  await request.delete(backendUrl(`/api/notes/${deleteId}`), { headers });
  await request.delete(backendUrl(`/api/notes/${purgeId}`), { headers });

  const noteResp = await request.get(backendUrl(`/api/notes/${archiveId}`), { headers });
  const noteBody = await noteResp.json();
  const archiveText = noteBody.text_preview as string;

  const deleteResp = await request.get(backendUrl(`/api/notes/${deleteId}`), { headers });
  const deleteBody = await deleteResp.json();
  const deleteText = deleteBody.text_preview as string;

  await page.goto("/#/box/archived");
  await expect(page.getByText(archiveText)).toBeVisible();

  const archiveCard = page.getByText(archiveText).locator("xpath=ancestor::div[contains(@class,'p-4')]").first();
  await archiveCard.getByRole("button", { name: "Вернуть" }).click();

  await expect.poll(async () => {
    const resp = await request.get(backendUrl("/api/notes?status=archived&page=1&page_size=50"), { headers });
    const body = await resp.json();
    return (body.items as Array<{ id: number }>).some((n) => n.id === archiveId);
  }).toBeFalsy();

  await page.goto("/#/box/deleted");
  await expect(page.getByText(deleteText)).toBeVisible();
  const deleteCard = page.getByText(deleteText).locator("xpath=ancestor::div[contains(@class,'p-4')]").first();
  await deleteCard.getByRole("button", { name: "Восстановить" }).click();

  await expect.poll(async () => {
    const resp = await request.get(backendUrl("/api/notes?status=deleted&page=1&page_size=50"), { headers });
    const body = await resp.json();
    return (body.items as Array<{ id: number }>).length;
  }).toBe(deletedBaselineCount + 1);

  await expect(page.getByRole("button", { name: "Очистить" })).toBeEnabled();

  let dialogHandled = false;
  page.on("dialog", async (dialog) => {
    dialogHandled = true;
    await dialog.accept();
  });

  await page.getByRole("button", { name: "Очистить" }).click();
  await expect.poll(() => dialogHandled).toBeTruthy();

  await expect.poll(async () => {
    const resp = await request.get(backendUrl("/api/notes?status=deleted&page=1&page_size=50"), { headers });
    const body = await resp.json();
    return (body.items as Array<{ id: number }>).length;
  }).toBe(0);
});
