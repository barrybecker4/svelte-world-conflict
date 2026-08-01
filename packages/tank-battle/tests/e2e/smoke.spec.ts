import { test, expect } from './fixtures/base-test';
import { createTankBattleGame, navigateToGame } from './helpers/game-setup';
import { startGameFromWaitingRoom, waitForWaitingRoomOrGameInterface } from 'e2e-shared/helpers/navigation';
import { expectArenaCanvasLaidOut } from 'e2e-shared/helpers/arenaCanvas';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates human vs AI game and shows arena', async ({ page }) => {
        const { gameId } = await createTankBattleGame(page, 'TestPilot');
        await navigateToGame(page, gameId);

        const view = await waitForWaitingRoomOrGameInterface(page);
        if (view === 'waiting-room') {
            await startGameFromWaitingRoom(page);
        }

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expectArenaCanvasLaidOut(page);

        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(300);
        await page.keyboard.up('ArrowLeft');
        await expect(page.getByTestId('game-interface')).toBeVisible();
        await expectArenaCanvasLaidOut(page);
    });
});
