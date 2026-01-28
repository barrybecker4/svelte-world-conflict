import { test as base } from '@playwright/test';

/**
 * Extended test fixture that ensures proper page cleanup.
 *
 * This fixture wraps the default page with cleanup logic that waits
 * for network idle before the page closes, preventing the
 * "transport was disconnected" errors from Vite's SSR module runner.
 */
export const test = base.extend({
    page: async ({ page }, use) => {
        await use(page);

        try {
            if (!page.isClosed()) {
                await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {});
            }
        } catch {
            // Page might already be closed or navigation in progress
        }
    }
});

export { expect } from '@playwright/test';
