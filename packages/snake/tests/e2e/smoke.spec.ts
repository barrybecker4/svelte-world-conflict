import { test, expect } from './fixtures/base-test';
import { createSnakeSoloViaApi, navigateToGame } from './helpers/game-setup';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates human vs AI game and shows arena', async ({ page }) => {
        const { gameId } = await createSnakeSoloViaApi(page, 'TestPilot');
        await navigateToGame(page, gameId);

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(300);
        await expect(page.getByTestId('game-interface')).toBeVisible();
        await expect(page.getByTestId('arena-canvas')).toBeVisible();
    });
});
