import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createBoggleGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';
import type { Page } from '@playwright/test';

const DICTIONARY = new Set(
    readFileSync(
        join(dirname(fileURLToPath(import.meta.url)), '../../../word-dictionary/src/data/words-3-12.txt'),
        'utf8'
    )
        .split('\n')
        .map(line => line.trim().toUpperCase())
        .filter(word => word.length >= 3 && word.length <= 5)
);

const DIRS = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1]
] as const;

type BoardCell = { r: number; c: number };

function cellLetters(cell: string): string {
    const trimmed = cell.trim();
    if (trimmed === 'Qu' || trimmed === 'QU') return 'QU';
    if (trimmed === 'Th' || trimmed === 'TH') return 'TH';
    return trimmed.toUpperCase();
}

async function readBoard(page: Page): Promise<string[][]> {
    const grid: string[][] = [];
    for (let r = 0; r < 8; r++) {
        const row: string[] = [];
        for (let c = 0; c < 8; c++) {
            const cell = page.getByTestId(`boggle-cell-${r}-${c}`);
            if (!(await cell.isVisible().catch(() => false))) break;
            row.push(((await cell.textContent()) ?? '').trim());
        }
        if (row.length === 0) break;
        grid.push(row);
    }
    if (grid.length === 0) {
        throw new Error('Could not read Word Shake board');
    }
    return grid;
}

function collectCandidateWords(grid: string[][]): { word: string; path: BoardCell[] }[] {
    const size = grid.length;
    const found: { word: string; path: BoardCell[] }[] = [];
    const seen = new Set<string>();

    function search(minLen: number, maxLen: number, maxToAdd: number): void {
        const limit = found.length + maxToAdd;
        function dfs(r: number, c: number, used: boolean[][], word: string, path: BoardCell[]): void {
            if (found.length >= limit) return;
            if (word.length >= minLen && word.length <= maxLen && !seen.has(word) && DICTIONARY.has(word)) {
                seen.add(word);
                found.push({ word, path: [...path] });
            }
            if (word.length >= maxLen) return;
            for (const [dr, dc] of DIRS) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr < 0 || nc < 0 || nr >= size || nc >= size || used[nr]![nc]) continue;
                used[nr]![nc] = true;
                path.push({ r: nr, c: nc });
                dfs(nr, nc, used, word + cellLetters(grid[nr]![nc]!), path);
                path.pop();
                used[nr]![nc] = false;
            }
        }

        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (found.length >= limit) return;
                const used = Array.from({ length: size }, () => Array(size).fill(false));
                used[r]![c] = true;
                dfs(r, c, used, cellLetters(grid[r]![c]!), [{ r, c }]);
            }
        }
    }

    search(3, 3, 20);
    search(4, 5, 10);
    return found;
}

async function submitBoardWords(page: Page, gameId: string): Promise<void> {
    await expect(page.getByTestId('boggle-cell-0-0')).toBeVisible({ timeout: 15000 });
    const wordInput = page.getByTestId('word-input');
    await expect(wordInput).toBeEnabled({ timeout: 15000 });
    await wordInput.scrollIntoViewIfNeeded();

    const grid = await readBoard(page);
    const candidates = collectCandidateWords(grid);
    const submit = page.getByTestId('word-submit');
    const wordItems = page.locator('[data-testid="my-words"] li');
    let accepted = 0;

    for (const candidate of candidates) {
        if (accepted >= 3) return;
        if (
            await page
                .getByTestId('boggle-results')
                .isVisible()
                .catch(() => false)
        ) {
            return;
        }

        const before = await wordItems.count();
        await wordInput.fill('');
        await wordInput.fill(candidate.word);
        await expect(wordInput).toHaveValue(candidate.word);
        await page.waitForTimeout(500);
        if (await submit.isEnabled().catch(() => false)) {
            await submit.click();
        }
        await page.waitForTimeout(500);

        if ((await wordItems.count()) > before) {
            accepted = await wordItems.count();
            continue;
        }

        const response = await page.request.post(`/api/game/${gameId}/add-word`, {
            data: { playerSlotIndex: 0, word: candidate.word }
        });
        const json = (await response.json().catch(() => ({}))) as { ok?: boolean };
        if (json.ok) {
            accepted += 1;
            await page.waitForTimeout(500);
        }
    }
}

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(150000);

    test('solo 1-minute round reaches results', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createBoggleGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('boggle-board')).toBeVisible();

        await submitBoardWords(page, gameId);

        await expect(page.getByTestId('boggle-results')).toBeVisible({ timeout: 90000 });
    });
});
