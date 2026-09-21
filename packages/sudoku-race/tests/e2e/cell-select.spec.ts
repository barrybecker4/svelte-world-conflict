import { devices } from '@playwright/test';
import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createSudokuGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

function editableCells(page: import('@playwright/test').Page) {
    return page.locator('[data-testid^="sudoku-cell-"]:not([data-testid*="notes"]):not([disabled])');
}

async function firstEditableCell(page: import('@playwright/test').Page) {
    const cells = editableCells(page);
    await expect(cells.first()).toBeVisible({ timeout: 30000 });
    return cells.first();
}

async function startSoloGame(
    page: import('@playwright/test').Page,
    settings: typeof GAME_SETTINGS.SOLO & { allowCellNotes?: boolean } = GAME_SETTINGS.SOLO
) {
    await page.goto('/');
    await skipInstructions(page);
    const { gameId } = await createSudokuGame(page, TEST_PLAYERS.PLAYER1, settings);
    await navigateToGame(page, gameId);
    await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
    return gameId;
}

test.describe('Cell selection', () => {
    test.setTimeout(120000);

    test('single click selects cell and enables numpad', async ({ page }) => {
        await startSoloGame(page);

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
            await startSoloGame(page, { ...GAME_SETTINGS.SOLO, allowCellNotes: true });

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

    test('touch pointerdown on another cell does not steal the numpad digit', async ({ browser }) => {
        const context = await browser.newContext({
            ...devices['iPad Pro 11'],
            hasTouch: true,
            isMobile: true
        });
        const page = await context.newPage();

        try {
            await startSoloGame(page);

            const cells = editableCells(page);
            await expect(cells.first()).toBeVisible({ timeout: 30000 });
            const count = await cells.count();
            expect(count).toBeGreaterThan(1);

            const selectedCell = cells.first();
            const grazedCell = cells.last();
            const selectedId = await selectedCell.getAttribute('data-testid');
            const grazedId = await grazedCell.getAttribute('data-testid');
            expect(selectedId).toBeTruthy();
            expect(grazedId).toBeTruthy();
            expect(grazedId).not.toBe(selectedId);

            await selectedCell.click();
            await expect(selectedCell).toHaveAttribute('aria-pressed', 'true');

            await grazedCell.dispatchEvent('pointerdown', {
                bubbles: true,
                cancelable: true,
                pointerId: 1,
                pointerType: 'touch',
                button: 0,
                buttons: 1,
                isPrimary: true
            });

            await expect(selectedCell).toHaveAttribute('aria-pressed', 'true');

            const seven = page.getByTestId('sudoku-numpad').getByRole('button', { name: '7', exact: true });
            await expect(seven).toBeEnabled();
            await seven.click();

            await expect(selectedCell.locator('.sudoku-cell-value')).toHaveText('7', { timeout: 10000 });
            await expect(grazedCell.locator('.sudoku-cell-value')).toHaveCount(0);
        } finally {
            await context.close();
        }
    });

    test('completed touch tap then numpad writes the digit in that cell', async ({ browser }) => {
        const context = await browser.newContext({
            ...devices['iPad Pro 11'],
            hasTouch: true,
            isMobile: true
        });
        const page = await context.newPage();

        try {
            await startSoloGame(page);

            const cell = await firstEditableCell(page);
            const box = await cell.boundingBox();
            expect(box).toBeTruthy();

            await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
            await expect(cell).toHaveAttribute('aria-pressed', 'true');

            const one = page.getByTestId('sudoku-numpad').getByRole('button', { name: '1', exact: true });
            await expect(one).toBeEnabled();
            await one.click();

            await expect(cell.locator('.sudoku-cell-value')).toHaveText('1', { timeout: 10000 });
        } finally {
            await context.close();
        }
    });
});
