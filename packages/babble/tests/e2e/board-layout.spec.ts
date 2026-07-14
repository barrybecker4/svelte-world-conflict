import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createBabbleGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Board layout', () => {
    test.setTimeout(120000);

    test('board grows past legacy 560px cap on wide short viewports', async ({ page }) => {
        await page.setViewportSize({ width: 1920, height: 800 });
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createBabbleGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);

        const board = page.getByTestId('babble-board');
        await expect(board).toBeVisible({ timeout: 30000 });

        const box = await board.boundingBox();
        expect(box).not.toBeNull();
        // Previously capped at 560px; grow with viewport when there is room.
        expect(box!.width).toBeGreaterThan(600);
        expect(box!.height).toBeGreaterThan(600);
        expect(Math.abs(box!.width - box!.height)).toBeLessThan(4);
    });
});
