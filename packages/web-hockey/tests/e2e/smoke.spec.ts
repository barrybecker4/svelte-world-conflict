import { test, expect } from './fixtures/base-test';

test.describe('Web Hockey smoke', () => {
    test('home loads', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByText('Web Hockey').first()).toBeVisible({ timeout: 15_000 });
    });
});
