import { letterValue, type Premium } from '../constants';
import type { BoardCell } from '../types';
import { cellKey } from './geometry';

/** Score one word; premiums apply only to newly placed cells. */
export function scoreWord(
    board: BoardCell[][],
    premiums: Premium[][],
    cells: Array<{ r: number; c: number }>,
    newCells: Set<string>
): number {
    let wordMul = 1;
    let sum = 0;
    for (const { r, c } of cells) {
        const cell = board[r][c];
        if (!cell.letter) throw new Error(`Expected letter at ${r},${c}`);
        let lv = letterValue(cell.letter, cell.isBlank);
        if (newCells.has(cellKey(r, c))) {
            const prem = premiums[r][c];
            if (prem === 'DL') lv *= 2;
            if (prem === 'TL') lv *= 3;
            if (prem === 'DW') wordMul *= 2;
            if (prem === 'TW') wordMul *= 3;
        }
        sum += lv;
    }
    return sum * wordMul;
}
