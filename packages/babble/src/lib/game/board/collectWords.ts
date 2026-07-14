import type { BoardCell, PlacementTile } from '../types';
import { cellKey } from './geometry';
import { extractWordThrough } from './extractWord';

export type WordSpan = { cells: Array<{ r: number; c: number }> };

/** Main line through first tile plus unique cross-words of length ≥ 2. */
export function collectPlayedWordSpans(
    board: BoardCell[][],
    placements: PlacementTile[],
    horizontal: boolean
): WordSpan[] {
    const main = extractWordThrough(
        board,
        placements[0].row,
        placements[0].col,
        horizontal ? 'h' : 'v'
    );

    const wordsToScore: WordSpan[] = [];
    if (main.letters.length >= 2) {
        wordsToScore.push({ cells: main.cells });
    }

    for (const p of placements) {
        const crossDir = horizontal ? 'v' : 'h';
        const cross = extractWordThrough(board, p.row, p.col, crossDir);
        if (cross.letters.length >= 2) {
            const key = wordSpanKey(cross.cells);
            if (!wordsToScore.some(w => wordSpanKey(w.cells) === key)) {
                wordsToScore.push({ cells: cross.cells });
            }
        }
    }

    return wordsToScore;
}

function wordSpanKey(cells: Array<{ r: number; c: number }>): string {
    return cells.map(c => cellKey(c.r, c.c)).join('|');
}

export function lettersOfSpan(board: BoardCell[][], cells: Array<{ r: number; c: number }>): string {
    return cells
        .map(c => {
            const letter = board[c.r][c.c].letter;
            if (!letter) throw new Error(`Expected letter at ${c.r},${c.c}`);
            return letter;
        })
        .join('');
}
