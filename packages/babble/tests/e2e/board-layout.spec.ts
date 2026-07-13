import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createBabbleGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Board layout', () => {
    test.setTimeout(120000);

    test('board stays large on wide short viewports (no cyclic % collapse)', async ({ page }) => {
        // Aspect ratio > 2:1 triggers side-by-side play-panel grid.
        await page.setViewportSize({ width: 1920, height: 800 });
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createBabbleGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);

        const board = page.getByTestId('babble-board');
        await expect(board).toBeVisible({ timeout: 30000 });

        const box = await board.boundingBox();
        expect(box).not.toBeNull();
        // Collapsed cyclic-% boards were ~20–40px; usable boards are hundreds of px.
        expect(box!.width).toBeGreaterThan(200);
        expect(box!.height).toBeGreaterThan(200);
        expect(Math.abs(box!.width - box!.height)).toBeLessThan(4);
    });
});
