import { pathLengths } from './paths';
import { UNREACHABLE, WIN_SCORE } from './layout';
import type { BarricadeState } from './types';

export interface PathStats {
    shortest: number;
    second: number;
    furthest: number;
}

export function pathStats(lengths: number[]): PathStats {
    const sorted = [...lengths].sort((a, b) => a - b);
    return {
        shortest: sorted[0] ?? UNREACHABLE,
        second: sorted[1] ?? UNREACHABLE,
        furthest: sorted[sorted.length - 1] ?? UNREACHABLE
    };
}

export function raceShift(before: PathStats, after: PathStats): number {
    return (
        26 * (after.shortest - before.shortest) +
        20 * (after.second - before.second) +
        8 * (after.furthest - before.furthest)
    );
}

/** Path-length worth from seat 0's point of view. A pawn already on an opponent home is ±4096. */
export function evaluate(state: BarricadeState): number {
    if (state.winner === 0) return WIN_SCORE;
    if (state.winner === 1) return -WIN_SCORE;
    const p1 = pathStats(pathLengths(state, 0));
    const p2 = pathStats(pathLengths(state, 1));
    if (p1.shortest === 0) return WIN_SCORE;
    if (p2.shortest === 0) return -WIN_SCORE;
    return raceShift(p1, p2);
}
