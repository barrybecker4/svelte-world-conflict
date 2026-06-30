import { MIN_WORD_LENGTH } from './constants';
import { getTrieRoot, type TrieNode } from './dictionary';
import { BOGGLE_DIRS, cellLetters, getGridSize } from './gridTiles';
import { wordPoints } from './scoring';
import type { PuzzleWord } from './types';

const MAX_WORD_LENGTH = 12;

export function findAllWordsOnGrid(grid: string[][]): PuzzleWord[] {
    const root = getTrieRoot();
    const found = new Set<string>();
    const size = getGridSize(grid);

    function dfs(r: number, c: number, node: TrieNode, path: string, used: boolean[][]): void {
        if (path.length > MAX_WORD_LENGTH) return;

        const letters = cellLetters(grid[r]![c]!);
        let cur = node;
        for (const ch of letters) {
            const next = cur.children.get(ch);
            if (!next) return;
            cur = next;
        }

        const newPath = path + letters;
        if (cur.isWord && newPath.length >= MIN_WORD_LENGTH) {
            found.add(newPath);
        }

        used[r]![c] = true;
        for (const [dr, dc] of BOGGLE_DIRS) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= size || nc < 0 || nc >= size || used[nr]![nc]) continue;
            dfs(nr, nc, cur, newPath, used);
        }
        used[r]![c] = false;
    }

    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            const used = Array.from({ length: size }, () => Array(size).fill(false));
            dfs(r, c, root, '', used);
        }
    }

    return [...found]
        .sort((a, b) => b.length - a.length || a.localeCompare(b))
        .map(word => ({
            word,
            length: word.length,
            points: wordPoints(word.length)
        }));
}
