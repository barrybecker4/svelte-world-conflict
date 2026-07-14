import type { BoardCell } from '../types';
import { cellLetter, inBounds } from './geometry';

export type WordCells = { letters: string[]; cells: Array<{ r: number; c: number }> };

/** Scan the contiguous word through (r,c) along the given axis. */
export function extractWordThrough(
    board: BoardCell[][],
    r: number,
    c: number,
    dir: 'h' | 'v'
): WordCells {
    const dr = dir === 'v' ? 1 : 0;
    const dc = dir === 'h' ? 1 : 0;
    let sr = r;
    let sc = c;
    while (inBounds(sr - dr, sc - dc) && cellLetter(board, sr - dr, sc - dc)) {
        sr -= dr;
        sc -= dc;
    }
    const cells: Array<{ r: number; c: number }> = [];
    let cr = sr;
    let cc = sc;
    while (inBounds(cr, cc) && cellLetter(board, cr, cc)) {
        cells.push({ r: cr, c: cc });
        cr += dr;
        cc += dc;
    }
    return {
        letters: cells.map(cell => {
            const letter = board[cell.r][cell.c].letter;
            if (!letter) throw new Error(`Expected letter at ${cell.r},${cell.c}`);
            return letter;
        }),
        cells
    };
}
