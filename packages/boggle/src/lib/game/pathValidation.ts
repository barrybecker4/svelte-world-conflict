import { MIN_WORD_LENGTH } from './constants';
import { isKnownWord, normalizeWordInput } from './dictionary';
import { BOGGLE_DIRS, cellLetters, GRID_SIZE } from './gridTiles';

function matchFromCell(cell: string, word: string): string | null {
    const letters = cellLetters(cell);
    const upper = word.toUpperCase();
    if (upper.startsWith(letters)) {
        return upper.slice(letters.length);
    }
    return null;
}

function dfs(grid: string[][], word: string, r: number, c: number, used: boolean[][]): boolean {
    if (word.length === 0) return true;

    const remaining = matchFromCell(grid[r]![c]!, word);
    if (remaining === null) return false;

    if (remaining.length === 0) return true;

    used[r]![c] = true;
    for (const [dr, dc] of BOGGLE_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE || used[nr]![nc]) continue;
        if (dfs(grid, remaining, nr, nc, used)) {
            used[r]![c] = false;
            return true;
        }
    }
    used[r]![c] = false;
    return false;
}

export function canFormWordOnGrid(grid: string[][], rawWord: string): boolean {
    const word = normalizeWordInput(rawWord);
    if (word.length < MIN_WORD_LENGTH) return false;

    for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
            const used = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
            if (dfs(grid, word, r, c, used)) return true;
        }
    }
    return false;
}

export function validateWordSubmission(
    grid: string[][],
    rawWord: string
): { ok: true; word: string } | { ok: false; reason: string } {
    const word = normalizeWordInput(rawWord);
    if (word.length < MIN_WORD_LENGTH) {
        return { ok: false, reason: 'Words must be at least 3 letters' };
    }
    if (!isKnownWord(word)) {
        return { ok: false, reason: 'Not in dictionary' };
    }
    if (!canFormWordOnGrid(grid, word)) {
        return { ok: false, reason: 'Not on board' };
    }
    return { ok: true, word };
}
