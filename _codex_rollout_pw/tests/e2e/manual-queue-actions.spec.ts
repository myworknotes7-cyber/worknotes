import { test, expect } from '@playwright/test';

test.describe('Manual Queue actions', () => {
  test('Select all / clear selection', async ({ page }) => {
    await page.goto('/#/process');
    await expect(page.getByTestId('manual-queue')).toBeVisible();

    const items = page.locator('[data-testid^="manual-item-"]');
    const count = await items.count();
    test.skip(count < 1, 'Need at least 1 item');

    await page.getByTestId('manual-actions-select-all').click();

    const firstId = (await items.first().getAttribute('data-testid'))!.replace('manual-item-', '');
    await expect(page.getByTestId(`manual-item-checkbox-${firstId}`)).toBeChecked();

    await page.getByTestId('manual-actions-clear-selection').click();
    await expect(page.getByTestId(`manual-item-checkbox-${firstId}`)).not.toBeChecked();
  });

  test('Resolve modal cancel does not trap UI', async ({ page }) => {
    await page.goto('/#/process');
    await expect(page.getByTestId('manual-queue')).toBeVisible();

    const firstItem = page.locator('[data-testid^="manual-item-"]').first();
    const id = (await firstItem.getAttribute('data-testid'))!.replace('manual-item-', '');

    await page.getByTestId(`manual-item-checkbox-${id}`).check();
    await page.getByTestId('manual-actions-resolve').click();
    await expect(page.getByTestId('resolve-modal')).toBeVisible();

    await page.getByTestId('resolve-cancel-button').click();
    await expect(page.getByTestId('resolve-modal')).toBeHidden();

    await page.getByTestId(`manual-item-checkbox-${id}`).click();
    await expect(page.getByTestId(`manual-item-checkbox-${id}`)).toBeChecked();
  });
});
