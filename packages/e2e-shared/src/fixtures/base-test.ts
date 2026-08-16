import { test as base, type APIRequestContext } from '@playwright/test';
import { cleanupGamesViaApi, drainTrackedGames } from '../helpers/cleanup.js';

type E2eCleanupFixtures = {
    _e2eCleanupTrackedGames: undefined;
};

/**
 * Extended test fixture that ensures proper page cleanup and best-effort
 * deletion of games tracked via `trackCreatedGame` / `createGameViaApi`.
 */
export const test = base.extend<E2eCleanupFixtures>({
    // Always run after each test, even when the test only uses `{ browser }`.
    _e2eCleanupTrackedGames: [
        async ({ request, baseURL }, use, testInfo) => {
            await use(undefined);

            const gameIds = drainTrackedGames();
            if (gameIds.length === 0) {
                return;
            }

            const result = await cleanupGamesViaApi(request as APIRequestContext, gameIds, {
                baseURL: baseURL ?? undefined
            });
            if (result.errors.length > 0) {
                console.warn(
                    `[e2e-cleanup] ${testInfo.title}: ${result.errors.length} cleanup error(s)`,
                    result.errors
                );
            }
        },
        { auto: true }
    ],

    page: async ({ page }, use) => {
        await use(page);

        try {
            if (!page.isClosed()) {
                await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {});
            }
        } catch {
            // Page might already be closed
        }
    }
});

export { expect } from '@playwright/test';
