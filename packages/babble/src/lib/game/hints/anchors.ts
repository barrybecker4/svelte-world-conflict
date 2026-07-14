import { BOARD_SIZE, CENTER } from '../constants';
import type { BoardCell } from '../types';
import { isBoardEmpty } from '../board/geometry';

export type Anchor = { row: number; col: number; dir: 'h' | 'v' };

/** Empty cells that can start a play (center if board empty; else cells touching tiles). */
export function findAnchorCells(board: BoardCell[][]): Anchor[] {
    const out: Anchor[] = [];
    if (isBoardEmpty(board)) {
        out.push({ row: CENTER, col: CENTER, dir: 'h' }, { row: CENTER, col: CENTER, dir: 'v' });
        return out;
    }
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            if (board[r][c].letter) continue;
            const touch =
                (r > 0 && board[r - 1][c].letter) ||
                (r < BOARD_SIZE - 1 && board[r + 1][c].letter) ||
                (c > 0 && board[r][c - 1].letter) ||
                (c < BOARD_SIZE - 1 && board[r][c + 1].letter);
            if (touch) {
                out.push({ row: r, col: c, dir: 'h' }, { row: r, col: c, dir: 'v' });
            }
        }
    }
    return out;
}
