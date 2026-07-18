import { test, expect } from './fixtures/base-test';
import { createWarfrontGame, navigateToGame } from './helpers/game-setup';
import { startGameFromWaitingRoom, waitForWaitingRoomOrGameInterface } from 'e2e-shared/helpers/navigation';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates human vs AI game and shows arena', async ({ page }) => {
        const { gameId } = await createWarfrontGame(page, 'TestPilot');
        await navigateToGame(page, gameId);

        const view = await waitForWaitingRoomOrGameInterface(page);
        if (view === 'waiting-room') {
            await startGameFromWaitingRoom(page);
        }

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        await page.keyboard.press('a');
        await page.waitForTimeout(300);
        await page.keyboard.up('a');
        await expect(page.getByTestId('game-interface')).toBeVisible();
    });
});
