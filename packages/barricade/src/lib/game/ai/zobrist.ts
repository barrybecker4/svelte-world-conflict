import { COLS, ROWS, cellIndex } from '../layout';
import type { BarricadeState, Phase, Seat, Wall } from '../types';

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return (t ^ (t >>> 14)) >>> 0;
    };
}

function rand64(next: () => number): bigint {
    const hi = BigInt(next());
    const lo = BigInt(next());
    return (hi << 32n) | lo;
}

const next = mulberry32(0xba11cade);
const CELLS = ROWS * COLS;
const EAST_N = ROWS * (COLS - 1);
const SOUTH_N = (ROWS - 1) * COLS;

const PAWN: bigint[][] = [Array.from({ length: CELLS }, () => rand64(next)), Array.from({ length: CELLS }, () => rand64(next))];
const EAST: bigint[] = Array.from({ length: EAST_N }, () => rand64(next));
const SOUTH: bigint[] = Array.from({ length: SOUTH_N }, () => rand64(next));
const SIDE = rand64(next);
const PHASE: Record<Phase, bigint> = {
    pawn: rand64(next),
    wall: rand64(next),
    done: rand64(next)
};
const WINNER: bigint[] = [rand64(next), rand64(next), rand64(next)];

function eastIndex(r: number, c: number): number {
    return r * (COLS - 1) + c;
}

function southIndex(r: number, c: number): number {
    return r * COLS + c;
}

function winnerIndex(winner: Seat | null): number {
    if (winner === null) return 0;
    return winner + 1;
}

export function computeZobrist(state: BarricadeState): bigint {
    let key = 0n;
    for (let seat = 0; seat < 2; seat++) {
        for (const pawn of state.pawns[seat]) {
            key ^= PAWN[seat][cellIndex(pawn.r, pawn.c)];
        }
    }
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS - 1; c++) {
            if (state.east[r][c]) key ^= EAST[eastIndex(r, c)];
        }
    }
    for (let r = 0; r < ROWS - 1; r++) {
        for (let c = 0; c < COLS; c++) {
            if (state.south[r][c]) key ^= SOUTH[southIndex(r, c)];
        }
    }
    if (state.currentPlayer === 1) key ^= SIDE;
    key ^= PHASE[state.phase];
    key ^= WINNER[winnerIndex(state.winner)];
    return key;
}

export function xorPawn(key: bigint, seat: Seat, r: number, c: number): bigint {
    return key ^ PAWN[seat][cellIndex(r, c)];
}

export function xorSide(key: bigint): bigint {
    return key ^ SIDE;
}

export function xorPhase(key: bigint, phase: Phase): bigint {
    return key ^ PHASE[phase];
}

export function xorWinner(key: bigint, winner: Seat | null): bigint {
    return key ^ WINNER[winnerIndex(winner)];
}

export function xorWallEdges(key: bigint, wall: Wall): bigint {
    if (wall.orientation === 'vertical') {
        return key ^ EAST[eastIndex(wall.r, wall.c)] ^ EAST[eastIndex(wall.r + 1, wall.c)];
    }
    return key ^ SOUTH[southIndex(wall.r, wall.c)] ^ SOUTH[southIndex(wall.r, wall.c + 1)];
}
