import { test, expect } from './fixtures/base-test';
import { createSplashGame, navigateToGame } from './helpers/game-setup';
import { startGameFromWaitingRoom, waitForWaitingRoomOrGameInterface } from 'e2e-shared/helpers/navigation';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates human vs AI game and shows arena', async ({ page }) => {
        const { gameId } = await createSplashGame(page, 'TestPilot');
        await navigateToGame(page, gameId);

        const view = await waitForWaitingRoomOrGameInterface(page);
        if (view === 'waiting-room') {
            await startGameFromWaitingRoom(page);
        }

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('arena-canvas')).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('power-meter')).toBeVisible();
        await expect(page.getByTestId('paint-mode-toggle')).toBeVisible();

        const canvas = page.getByTestId('arena-canvas');
        const box = await canvas.boundingBox();
        expect(box).toBeTruthy();
        if (box) {
            await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
            await page.mouse.down();
            await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.55, {
                steps: 5
            });
            await page.mouse.up();
        }

        await expect(page.getByTestId('game-interface')).toBeVisible();
    });
});
