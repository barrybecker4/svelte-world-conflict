import { test, expect } from './fixtures/base-test';
import { createTankBattleGame, navigateToGame } from './helpers/game-setup';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates human vs AI game and shows arena', async ({ page }) => {
        const { gameId } = await createTankBattleGame(page, 'TestPilot');
        await navigateToGame(page, gameId);

        const gameInterface = page.getByTestId('game-interface');
        const waitingRoom = page.getByTestId('waiting-room');

        await expect(gameInterface.or(waitingRoom)).toBeVisible({ timeout: 30000 });

        if (await waitingRoom.isVisible()) {
            await page.getByRole('button', { name: 'Start Battle' }).click();
        }

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(300);
        await page.keyboard.up('ArrowLeft');
        await expect(page.getByTestId('game-interface')).toBeVisible();
    });
});
