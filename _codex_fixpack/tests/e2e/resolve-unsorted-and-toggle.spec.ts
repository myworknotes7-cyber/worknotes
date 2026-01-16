import { test, expect } from '@playwright/test';

test.describe('Resolve manual override + Unsorted + system tags toggle', () => {
  test('single resolve -> choose Unsorted -> apply, modal closes, item removed', async ({ page }) => {
    await page.goto('/#/process');
    await expect(page.getByTestId('manual-queue')).toBeVisible();

    const firstItem = page.locator('[data-testid^="manual-item-"]').first();
    await expect(firstItem).toBeVisible();
    const idAttr = await firstItem.getAttribute('data-testid');
    const itemId = idAttr?.replace('manual-item-', '') || 'unknown';

    await page.getByTestId(`manual-item-checkbox-${itemId}`).check();
    await page.getByTestId('manual-actions-resolve').click();
    await expect(page.getByTestId('resolve-modal')).toBeVisible();

    // toggle exists and default ON
    const toggle = page.getByTestId('resolve-apply-system-tags');
    await expect(toggle).toBeVisible();
    await expect(toggle).toBeChecked();

    // choose unsorted
    const domainSelect = page.getByTestId('resolve-domain-select');
    await domainSelect.selectOption({ value: 'unsorted' }).catch(async () => {
      await domainSelect.selectOption({ label: /Входящее|Unsorted/i });
    });

    await page.getByTestId('resolve-apply-button').click();
    await expect(page.getByTestId('resolve-modal')).toBeHidden({ timeout: 20_000 });

    await expect(page.getByTestId(`manual-item-${itemId}`)).toHaveCount(0);
  });

  test('bulk resolve does not apply carried ruleId (rule select disabled/hidden)', async ({ page }) => {
    await page.goto('/#/process');
    await expect(page.getByTestId('manual-queue')).toBeVisible();

    const items = page.locator('[data-testid^="manual-item-"]');
    const count = await items.count();
    test.skip(count < 2, 'Need at least 2 items');

    const id1 = (await items.nth(0).getAttribute('data-testid'))!.replace('manual-item-', '');
    const id2 = (await items.nth(1).getAttribute('data-testid'))!.replace('manual-item-', '');

    await page.getByTestId(`manual-item-checkbox-${id1}`).check();
    await page.getByTestId(`manual-item-checkbox-${id2}`).check();

    await page.getByTestId('manual-actions-resolve').click();
    await expect(page.getByTestId('resolve-modal')).toBeVisible();

    const ruleSelect = page.getByTestId('resolve-rule-select');
    // Either hidden or disabled in bulk
    const isVisible = await ruleSelect.isVisible().catch(() => false);
    if (isVisible) {
      await expect(ruleSelect).toBeDisabled();
    }

    const domainSelect = page.getByTestId('resolve-domain-select');
    await domainSelect.selectOption({ value: 'unsorted' }).catch(async () => {
      await domainSelect.selectOption({ label: /Входящее|Unsorted/i });
    });

    await page.getByTestId('resolve-apply-button').click();
    await expect(page.getByTestId('resolve-modal')).toBeHidden({ timeout: 20_000 });

    await expect(page.getByTestId(`manual-item-${id1}`)).toHaveCount(0);
    await expect(page.getByTestId(`manual-item-${id2}`)).toHaveCount(0);
  });

  test('domain list hides conflict-*', async ({ page }) => {
    await page.goto('/#/process');
    await expect(page.getByTestId('manual-queue')).toBeVisible();

    const firstItem = page.locator('[data-testid^="manual-item-"]').first();
    const id = (await firstItem.getAttribute('data-testid'))!.replace('manual-item-', '');

    await page.getByTestId(`manual-item-checkbox-${id}`).check();
    await page.getByTestId('manual-actions-resolve').click();
    await expect(page.getByTestId('resolve-modal')).toBeVisible();

    const domainSelect = page.getByTestId('resolve-domain-select');
    const options = await domainSelect.locator('option').allTextContents();
    expect(options.join(' ')).not.toMatch(/conflict-/i);

    await page.getByTestId('resolve-cancel-button').click();
    await expect(page.getByTestId('resolve-modal')).toBeHidden();
  });
});
