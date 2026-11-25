import type { ColorIndex } from './types';

/** Fail fast if pegs are the wrong length or outside the palette. */
export function assertValidPegs(
    pegs: ColorIndex[],
    positions: number,
    numColors: number,
    label: 'Secret' | 'Guess'
): void {
    if (pegs.length !== positions) {
        throw new Error(`${label} must have ${positions} positions`);
    }
    for (const p of pegs) {
        if (!Number.isInteger(p) || p < 0 || p >= numColors) {
            throw new Error(`Invalid color index ${p}`);
        }
    }
}
