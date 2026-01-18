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
        // Use the page as normal
        await use(page);

        // Cleanup: wait for any pending network requests to complete
        // before Playwright closes the page and potentially kills the server
        try {
            // Only wait if page is still open
            if (!page.isClosed()) {
                await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {
                    // Ignore timeout - just best effort cleanup
                });
            }
        } catch {
            // Page might already be closed or navigation in progress
        }
    }
});

export { expect } from '@playwright/test';
