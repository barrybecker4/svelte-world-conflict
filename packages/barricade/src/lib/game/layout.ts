import type { Cell, Seat } from './types';

export const ROWS = 14;
export const COLS = 11;
export const UNREACHABLE = 99;
export const WIN_SCORE = 4096;

/** Seat 0 homes are row 11, columns 4 and 8. Seat 1 homes are row 4, columns 4 and 8. */
export const HOMES: [Cell, Cell][] = [
    [
        { r: 10, c: 3 },
        { r: 10, c: 7 }
    ],
    [
        { r: 3, c: 3 },
        { r: 3, c: 7 }
    ]
];

export function sameCell(a: Cell, b: Cell): boolean {
    return a.r === b.r && a.c === b.c;
}

export function isHome(seat: Seat, cell: Cell): boolean {
    return HOMES[seat].some(h => sameCell(h, cell));
}

export function cellIndex(r: number, c: number): number {
    return r * COLS + c;
}

export function opponentSeat(seat: Seat): Seat {
    return (1 - seat) as Seat;
}
