import type { GridComponents, ValuesMap } from './types';

/** MRV is Minimum Remaingin Values */
export function findMrvCell(comps: GridComponents, values: ValuesMap): { key: string; size: number } | null {
    let best: { key: string; size: number } | null = null;
    for (const key of comps.allCells) {
        const candidates = values[key];
        if (!candidates) continue;
        const size = candidates.size;
        if (size > 1 && (best === null || size < best.size)) {
            best = { key, size };
        }
    }
    return best;
}

export function isFullyAssigned(comps: GridComponents, values: ValuesMap): boolean {
    return findMrvCell(comps, values) === null;
}
