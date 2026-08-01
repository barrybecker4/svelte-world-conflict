import { test, expect } from './fixtures/base-test';
import { createTankBattleGame, navigateToGame } from './helpers/game-setup';
import { startGameFromWaitingRoom, waitForWaitingRoomOrGameInterface } from 'e2e-shared/helpers/navigation';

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

        // Guard against cqh collapse (0×0 canvas with live audio/UI).
        const canvas = page.getByTestId('arena-canvas');
        await expect(canvas).toBeVisible({ timeout: 10000 });
        const box = await canvas.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThan(100);
        expect(box!.height).toBeGreaterThan(100);

        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(300);
        await page.keyboard.up('ArrowLeft');
        await expect(page.getByTestId('game-interface')).toBeVisible();
    });
});
