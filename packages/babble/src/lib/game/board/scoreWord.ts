import { letterValue, type Premium } from '../constants';
import type { BoardCell, WordMulFactor, WordScoreBreakdown } from '../types';
import { cellKey } from './geometry';

/** Analyze one word; premiums apply only to newly placed cells. */
export function analyzeWordScore(
    board: BoardCell[][],
    premiums: Premium[][],
    cells: Array<{ r: number; c: number }>,
    newCells: Set<string>,
    word: string
): WordScoreBreakdown {
    let letterSum = 0;
    const terms: WordScoreBreakdown['terms'] = [];
    const wordMuls: WordMulFactor[] = [];

    for (const { r, c } of cells) {
        const cell = board[r][c];
        if (!cell.letter) throw new Error(`Expected letter at ${r},${c}`);
        const face = letterValue(cell.letter, cell.isBlank);
        let letterMul: 1 | 2 | 3 = 1;
        let premium: 'DL' | 'TL' | 'DW' | 'TW' | null = null;

        if (newCells.has(cellKey(r, c))) {
            const prem = premiums[r][c];
            if (prem === 'DL') {
                letterMul = 2;
                premium = 'DL';
            } else if (prem === 'TL') {
                letterMul = 3;
                premium = 'TL';
            } else if (prem === 'DW') {
                premium = 'DW';
                wordMuls.push({ mul: 2, premium: 'DW' });
            } else if (prem === 'TW') {
                premium = 'TW';
                wordMuls.push({ mul: 3, premium: 'TW' });
            }
        }

        terms.push({ value: face, letterMul, premium });
        letterSum += face * letterMul;
    }

    const wordMul = wordMuls.reduce((acc, f) => acc * f.mul, 1);
    return {
        word,
        cells: cells.map(({ r, c }) => ({ r, c })),
        terms,
        wordMuls,
        score: letterSum * wordMul
    };
}

/** Score one word; premiums apply only to newly placed cells. */
export function scoreWord(
    board: BoardCell[][],
    premiums: Premium[][],
    cells: Array<{ r: number; c: number }>,
    newCells: Set<string>
): number {
    const word = cells
        .map(({ r, c }) => {
            const letter = board[r][c].letter;
            if (!letter) throw new Error(`Expected letter at ${r},${c}`);
            return letter;
        })
        .join('');
    return analyzeWordScore(board, premiums, cells, newCells, word).score;
}
