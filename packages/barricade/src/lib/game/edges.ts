import { COLS, ROWS } from './layout';
import type { BarricadeState } from './types';

export const ORTHO: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
];

export const DIAG: Array<[number, number]> = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1]
];

export function emptyEdges(): { east: boolean[][]; south: boolean[][] } {
    return {
        east: Array.from({ length: ROWS }, () => Array<boolean>(COLS - 1).fill(false)),
        south: Array.from({ length: ROWS - 1 }, () => Array<boolean>(COLS).fill(false))
    };
}

export function cloneEdges(state: BarricadeState): { east: boolean[][]; south: boolean[][] } {
    return {
        east: state.east.map(row => row.slice()),
        south: state.south.map(row => row.slice())
    };
}

export function edgeOpen(state: BarricadeState, r: number, c: number, dr: number, dc: number): boolean {
    if (dr === -1) return r > 0 && !state.south[r - 1][c];
    if (dr === 1) return r + 1 < ROWS && !state.south[r][c];
    if (dc === -1) return c > 0 && !state.east[r][c - 1];
    if (dc === 1) return c + 1 < COLS && !state.east[r][c];
    return false;
}

export function edgeKey(r: number, c: number, dr: number, dc: number): string {
    if (dr === -1) return `s:${r - 1}:${c}`;
    if (dr === 1) return `s:${r}:${c}`;
    if (dc === -1) return `e:${r}:${c - 1}`;
    return `e:${r}:${c}`;
}

export function elbowOpen(
    state: BarricadeState,
    r: number,
    c: number,
    dr: number,
    dc: number,
    rowFirst: boolean
): boolean {
    if (rowFirst) {
        return edgeOpen(state, r, c, dr, 0) && edgeOpen(state, r + dr, c, 0, dc);
    }
    return edgeOpen(state, r, c, 0, dc) && edgeOpen(state, r, c + dc, dr, 0);
}
