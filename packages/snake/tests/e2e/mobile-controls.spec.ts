import { devices } from '@playwright/test';
import { test, expect } from './fixtures/base-test';
import { createSnakeSoloViaApi, navigateToGame } from './helpers/game-setup';

test.describe('Mobile turn controls', () => {
    test.setTimeout(120000);

    test('shows left/right buttons on a touch device and they stay usable', async ({ browser }) => {
        const context = await browser.newContext({
            ...devices['iPhone 13'],
            hasTouch: true,
            isMobile: true
        });
        const page = await context.newPage();

        try {
            const { gameId } = await createSnakeSoloViaApi(page, 'TouchPilot');
            await navigateToGame(page, gameId);

            await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page.getByTestId('arena-canvas')).toBeVisible();

            const controls = page.getByTestId('mobile-turn-controls');
            await expect(controls).toBeVisible({ timeout: 10000 });

            const left = page.getByTestId('mobile-turn-left');
            const right = page.getByTestId('mobile-turn-right');
            await expect(left).toBeVisible();
            await expect(right).toBeVisible();

            // Wait until the local snake can turn (countdown → playing).
            await expect(left).toBeEnabled({ timeout: 30000 });
            await left.tap();
            await right.tap();

            await expect(page.getByTestId('arena-canvas')).toBeVisible();
            await expect(page.getByTestId('game-interface')).toBeVisible();
        } finally {
            await context.close();
        }
    });
});
