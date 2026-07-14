import { BOARD_SIZE } from '../constants';
import type { BoardCell } from '../types';

export function inBounds(r: number, c: number): boolean {
    return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

export function cellKey(row: number, col: number): string {
    return `${row},${col}`;
}

export function cellLetter(board: BoardCell[][], r: number, c: number): string | null {
    return board[r]?.[c]?.letter ?? null;
}

export function hasOrthogonalNeighbor(board: BoardCell[][], r: number, c: number): boolean {
    const dirs = [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0]
    ] as const;
    for (const [dr, dc] of dirs) {
        if (cellLetter(board, r + dr, c + dc)) return true;
    }
    return false;
}

export function isBoardEmpty(board: BoardCell[][]): boolean {
    for (const row of board) {
        for (const cell of row) {
            if (cell.letter) return false;
        }
    }
    return true;
}
