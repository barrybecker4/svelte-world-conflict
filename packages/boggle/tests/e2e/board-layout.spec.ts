import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createBoggleGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Board layout', () => {
    test.setTimeout(120000);

    test('board stays large on wide short viewports (no cyclic % collapse)', async ({ page }) => {
        // Aspect ratio > 2:1 triggers side-by-side play-panel grid.
        await page.setViewportSize({ width: 1920, height: 800 });
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createBoggleGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);

        const board = page.getByTestId('boggle-board');
        await expect(board).toBeVisible({ timeout: 30000 });

        const box = await board.boundingBox();
        expect(box).not.toBeNull();
        // Collapsed cyclic-% boards were ~20–40px; usable boards are hundreds of px.
        expect(box!.width).toBeGreaterThan(200);
        expect(box!.height).toBeGreaterThan(200);
        expect(Math.abs(box!.width - box!.height)).toBeLessThan(4);
    });

    test('board fits within narrow phone viewports', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createBoggleGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);

        const board = page.getByTestId('boggle-board');
        await expect(board).toBeVisible({ timeout: 30000 });

        const metrics = await board.evaluate(el => {
            const rect = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            const lastCell = el.querySelector('[data-testid="boggle-cell-0-3"]');
            const cellRect = lastCell?.getBoundingClientRect();
            return {
                width: rect.width,
                height: rect.height,
                left: rect.left,
                right: rect.right,
                boardMax: style.getPropertyValue('--board-max').trim(),
                cssWidth: style.width,
                cssMaxWidth: style.maxWidth,
                viewportWidth: window.innerWidth,
                lastCellRight: cellRect?.right ?? null
            };
        });

        expect(metrics.width).toBeGreaterThan(120);
        expect(Math.abs(metrics.width - metrics.height)).toBeLessThan(4);
        // Must fit in the viewport with a little slack for subpixel rounding.
        expect(metrics.right).toBeLessThanOrEqual(metrics.viewportWidth + 1);
        expect(metrics.left).toBeGreaterThanOrEqual(-1);
        expect(metrics.width).toBeLessThanOrEqual(metrics.viewportWidth - 8);
        expect(metrics.lastCellRight).not.toBeNull();
        expect(metrics.lastCellRight!).toBeLessThanOrEqual(metrics.viewportWidth + 1);
    });

    test('board still fits when height-only --board-max would overflow', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createBoggleGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);

        const board = page.getByTestId('boggle-board');
        await expect(board).toBeVisible({ timeout: 30000 });

        // Height-only board-max (laptop-style) + broken max-width guard — the failure
        // mode when width terms are dropped and nested max-width min() is ignored.
        await page.locator('.play-content').evaluate(el => {
            el.style.setProperty('--board-max', 'min(85svh, 72rem)');
        });
        await board.evaluate(el => {
            el.style.maxWidth = 'none';
        });

        const metrics = await board.evaluate(el => {
            const rect = el.getBoundingClientRect();
            const lastCell = el.querySelector('[data-testid="boggle-cell-0-3"]');
            return {
                right: rect.right,
                width: rect.width,
                viewportWidth: window.innerWidth,
                lastCellRight: lastCell?.getBoundingClientRect().right ?? null
            };
        });

        expect(metrics.width).toBeGreaterThan(120);
        expect(metrics.right).toBeLessThanOrEqual(metrics.viewportWidth + 1);
        expect(metrics.lastCellRight).not.toBeNull();
        expect(metrics.lastCellRight!).toBeLessThanOrEqual(metrics.viewportWidth + 1);
    });
});
