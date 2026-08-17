import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createSudokuGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';
import type { Page } from '@playwright/test';

const SIZE = 4;
const BOX = 2;

function isValidPlacement(board: number[][], row: number, col: number, value: number): boolean {
    for (let i = 0; i < SIZE; i++) {
        if (board[row]![i] === value || board[i]![col] === value) return false;
    }
    const boxRow = Math.floor(row / BOX) * BOX;
    const boxCol = Math.floor(col / BOX) * BOX;
    for (let r = 0; r < BOX; r++) {
        for (let c = 0; c < BOX; c++) {
            if (board[boxRow + r]![boxCol + c] === value) return false;
        }
    }
    return true;
}

function solveFourByFour(board: number[][]): boolean {
    for (let row = 0; row < SIZE; row++) {
        for (let col = 0; col < SIZE; col++) {
            if (board[row]![col] !== 0) continue;
            for (let value = 1; value <= SIZE; value++) {
                if (!isValidPlacement(board, row, col, value)) continue;
                board[row]![col] = value;
                if (solveFourByFour(board)) return true;
                board[row]![col] = 0;
            }
            return false;
        }
    }
    return true;
}

async function readPuzzle(page: Page): Promise<{ puzzle: number[][]; given: boolean[][] }> {
    const puzzle: number[][] = [];
    const given: boolean[][] = [];
    for (let row = 0; row < SIZE; row++) {
        const puzzleRow: number[] = [];
        const givenRow: boolean[] = [];
        for (let col = 0; col < SIZE; col++) {
            const cell = page.getByTestId(`sudoku-cell-${row}-${col}`);
            const isGiven = await cell.isDisabled();
            const valueEl = cell.locator('.sudoku-cell-value');
            const text = (await valueEl.count()) > 0 ? ((await valueEl.textContent()) ?? '').trim() : '';
            const value = parseInt(text, 10);
            givenRow.push(isGiven);
            puzzleRow.push(isGiven && Number.isFinite(value) ? value : 0);
        }
        puzzle.push(puzzleRow);
        given.push(givenRow);
    }
    return { puzzle, given };
}

async function fillFourByFourUntilComplete(page: Page, gameId: string): Promise<void> {
    const numpad = page.getByTestId('sudoku-numpad');
    await expect(numpad).toBeVisible();

    const { puzzle, given } = await readPuzzle(page);
    const solution = puzzle.map(row => [...row]);
    if (!solveFourByFour(solution)) {
        throw new Error(`Could not solve 4x4 from givens: ${JSON.stringify(puzzle)}`);
    }

    for (let row = 0; row < SIZE; row++) {
        for (let col = 0; col < SIZE; col++) {
            const complete = page.getByTestId('game-complete-modal');
            if (await complete.isVisible().catch(() => false)) {
                return;
            }
            if (given[row]![col]) continue;

            const cell = page.getByTestId(`sudoku-cell-${row}-${col}`);
            const value = solution[row]![col]!;
            const digit = String(value);
            if (await cell.isEnabled().catch(() => false)) {
                await cell.click();
                const digitBtn = numpad.getByRole('button', { name: digit, exact: true });
                if (await digitBtn.isEnabled().catch(() => false)) {
                    await digitBtn.click();
                }
            }

            await page.request.post(`/api/game/${gameId}/set-cell`, {
                data: { playerSlotIndex: 0, row, col, value }
            });

            await page
                .waitForFunction(
                    ({ testId }) => {
                        if (document.querySelector('[data-testid="game-complete-modal"]')) return true;
                        const el = document.querySelector(`[data-testid="${testId}"]`);
                        return !!el?.className.includes('sudoku-cell--correct');
                    },
                    { testId: `sudoku-cell-${row}-${col}` },
                    { timeout: 8000 }
                )
                .catch(() => undefined);
        }
    }
}

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(120000);

    test('solo 4x4 easy puzzle reaches complete modal', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createSudokuGame(page, TEST_PLAYERS.PLAYER1, {
            maxPlayers: 1,
            gridSize: 4,
            mistakeLimit: 0
        });
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('sudoku-grid')).toBeVisible();

        await fillFourByFourUntilComplete(page, gameId);

        await expect(page.getByTestId('game-complete-modal')).toBeVisible({ timeout: 20000 });
        await expect(page.getByText('Puzzle solved!')).toBeVisible();
        await expect(page.getByTestId('success-elapsed')).toBeVisible();
    });
});
