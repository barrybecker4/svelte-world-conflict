import type { ColorIndex } from '../types';

/** All codes of length `positions` over `numColors` (may be large: 7^7 = 823543). */
export function enumerateCodes(positions: number, numColors: number): ColorIndex[][] {
    const out: ColorIndex[][] = [];
    const cur: ColorIndex[] = new Array(positions).fill(0);

    function rec(i: number): void {
        if (i === positions) {
            out.push(cur.slice());
            return;
        }
        for (let c = 0; c < numColors; c++) {
            cur[i] = c;
            rec(i + 1);
        }
    }
    rec(0);
    return out;
}

export function pickRandom<T>(items: T[], rng = Math.random): T {
    if (items.length === 0) throw new Error('pickRandom: empty');
    return items[Math.floor(rng() * items.length)];
}
