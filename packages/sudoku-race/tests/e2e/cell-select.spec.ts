import { devices } from '@playwright/test';
import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createSudokuGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

async function firstEditableCell(page: import('@playwright/test').Page) {
    const cells = page.locator('[data-testid^="sudoku-cell-"]:not([disabled])');
    await expect(cells.first()).toBeVisible({ timeout: 30000 });
    return cells.first();
}

test.describe('Cell selection', () => {
    test.setTimeout(120000);

    test('single click selects cell and enables numpad', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createSudokuGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        const cell = await firstEditableCell(page);
        const numpad = page.getByTestId('sudoku-numpad');
        await expect(numpad.getByRole('button', { name: '1' })).toBeDisabled();

        await cell.click();

        await expect(cell).toHaveAttribute('aria-pressed', 'true');
        await expect(numpad.getByRole('button', { name: '1' })).toBeEnabled();
    });

    test('single touch selects cell when notes affordance is enabled', async ({ browser }) => {
        const context = await browser.newContext({
            ...devices['iPad Pro 11'],
            hasTouch: true,
            isMobile: true
        });
        const page = await context.newPage();

        try {
            await page.goto('/');
            await skipInstructions(page);

            const { gameId } = await createSudokuGame(page, TEST_PLAYERS.PLAYER1, {
                ...GAME_SETTINGS.SOLO,
                allowCellNotes: true
            });
            await navigateToGame(page, gameId);
            await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

            const cell = await firstEditableCell(page);
            const box = await cell.boundingBox();
            expect(box).toBeTruthy();

            await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);

            await expect(cell).toHaveAttribute('aria-pressed', 'true');
            await expect(page.getByTestId('sudoku-numpad').getByRole('button', { name: '1' })).toBeEnabled();
        } finally {
            await context.close();
        }
    });
});
