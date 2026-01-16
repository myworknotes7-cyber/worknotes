import { test, expect } from '@playwright/test';

test.describe('Unsorted + Manual Queue + Resolve', () => {
  test('Resolve single -> Unsorted -> item removed', async ({ page }) => {
    await page.goto('/#/process');
    await expect(page.getByTestId('manual-queue')).toBeVisible();

    const firstItem = page.locator('[data-testid^="manual-item-"]').first();
    await expect(firstItem).toBeVisible();

    const idAttr = await firstItem.getAttribute('data-testid');
    const itemId = idAttr?.replace('manual-item-', '') || 'unknown';

    await page.getByTestId(`manual-item-checkbox-${itemId}`).check();
    await page.getByTestId('manual-actions-resolve').click();

    await expect(page.getByTestId('resolve-modal')).toBeVisible();

    const domainSelect = page.getByTestId('resolve-domain-select');
    await domainSelect.selectOption({ value: 'unsorted' }).catch(async () => {
      await domainSelect.selectOption({ label: /Входящее|Unsorted/i });
    });

    const applyBtn = page.getByTestId('resolve-apply-button');
    await expect(applyBtn).toBeEnabled();
    await applyBtn.click();

    await expect(page.getByTestId('resolve-modal')).toBeHidden({ timeout: 20_000 });
    await expect(page.getByTestId(`manual-item-${itemId}`)).toHaveCount(0);
  });

  test('Bulk resolve -> Unsorted removes all selected', async ({ page }) => {
    await page.goto('/#/process');
    await expect(page.getByTestId('manual-queue')).toBeVisible();

    const items = page.locator('[data-testid^="manual-item-"]');
    const count = await items.count();
    test.skip(count < 2, 'Need at least 2 items for bulk');

    const id1 = (await items.nth(0).getAttribute('data-testid'))!.replace('manual-item-', '');
    const id2 = (await items.nth(1).getAttribute('data-testid'))!.replace('manual-item-', '');

    await page.getByTestId(`manual-item-checkbox-${id1}`).check();
    await page.getByTestId(`manual-item-checkbox-${id2}`).check();

    await page.getByTestId('manual-actions-resolve').click();
    await expect(page.getByTestId('resolve-modal')).toBeVisible();

    const domainSelect = page.getByTestId('resolve-domain-select');
    await domainSelect.selectOption({ value: 'unsorted' }).catch(async () => {
      await domainSelect.selectOption({ label: /Входящее|Unsorted/i });
    });

    const applyBtn = page.getByTestId('resolve-apply-button');
    await expect(applyBtn).toBeEnabled();
    await applyBtn.click();

    await expect(page.getByTestId('resolve-modal')).toBeHidden({ timeout: 20_000 });
    await expect(page.getByTestId(`manual-item-${id1}`)).toHaveCount(0);
    await expect(page.getByTestId(`manual-item-${id2}`)).toHaveCount(0);
  });

  test('Resolve domain list hides conflict-*', async ({ page }) => {
    await page.goto('/#/process');
    await expect(page.getByTestId('manual-queue')).toBeVisible();

    const firstItem = page.locator('[data-testid^="manual-item-"]').first();
    const id = (await firstItem.getAttribute('data-testid'))!.replace('manual-item-', '');

    await page.getByTestId(`manual-item-checkbox-${id}`).check();
    await page.getByTestId('manual-actions-resolve').click();
    await expect(page.getByTestId('resolve-modal')).toBeVisible();

    const domainSelect = page.getByTestId('resolve-domain-select');
    const optionsText = await domainSelect.locator('option').allTextContents();
    expect(optionsText.join(' ')).not.toMatch(/conflict-/i);

    await page.getByTestId('resolve-cancel-button').click();
    await expect(page.getByTestId('resolve-modal')).toBeHidden();
  });
});
