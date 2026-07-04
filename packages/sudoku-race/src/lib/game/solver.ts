import {
    type BaseSize,
    type GridComponents,
    type ValuesMap,
    assign,
    getComponents,
    getComponentsForGridSize,
    gridFromValuesMap,
    gridSizeToBaseSize,
    initialValuesMap,
    type GridSize,
    valuesMapFromGrid
} from './units';

export function search(comps: GridComponents, values: ValuesMap): ValuesMap | null {
    let best: { key: string; size: number } | null = null;
    for (const key of comps.allCells) {
        const candidates = values[key];
        if (!candidates) continue;
        const size = candidates.size;
        if (size > 1 && (best === null || size < best.size)) {
            best = { key, size };
        }
    }

    if (!best) return values;

    const candidates = values[best.key]!;
    for (const value of candidates) {
        const next = assign(comps, best.key, value, { ...values });
        if (next) {
            const result = search(comps, next);
            if (result) return result;
        }
    }
    return null;
}

export function solveGrid(grid: number[][]): number[][] | null {
    const len = grid.length;
    const baseSize = Math.sqrt(len) as BaseSize;
    const comps = getComponents(baseSize);
    const values = valuesMapFromGrid(grid, comps);
    if (!values) return null;
    const solved = search(comps, values);
    if (!solved) return null;
    return gridFromValuesMap(solved, comps);
}

export function countSolutions(grid: number[][], limit = 2): number {
    const len = grid.length;
    const baseSize = Math.sqrt(len) as BaseSize;
    const comps = getComponents(baseSize);
    const values = valuesMapFromGrid(grid, comps);
    if (!values) return 0;
    return countSearch(comps, values, limit);
}

function countSearch(comps: GridComponents, values: ValuesMap, limit: number): number {
    let best: { key: string; size: number } | null = null;
    for (const key of comps.allCells) {
        const candidates = values[key];
        if (!candidates) continue;
        const size = candidates.size;
        if (size > 1 && (best === null || size < best.size)) {
            best = { key, size };
        }
    }

    if (!best) return 1;

    let count = 0;
    const candidates = values[best.key]!;
    for (const value of candidates) {
        const next = assign(comps, best.key, value, { ...values });
        if (next) {
            count += countSearch(comps, next, limit);
            if (count >= limit) return count;
        }
    }
    return count;
}

export function generateFullSolution(gridSize: GridSize, seed: number): number[][] {
    const baseSize = gridSizeToBaseSize(gridSize);
    const comps = getComponentsForGridSize(gridSize);
    let values = initialValuesMap(comps);
    const rng = mulberry32(seed);

    function fill(): ValuesMap | null {
        let best: { key: string; size: number } | null = null;
        for (const key of comps.allCells) {
            const candidates = values[key];
            if (!candidates) continue;
            const size = candidates.size;
            if (size > 1 && (best === null || size < best.size)) {
                best = { key, size };
            }
        }
        if (!best) return values;

        const shuffled = shuffle([...values[best.key]!], rng);
        for (const value of shuffled) {
            const next = assign(comps, best.key, value, { ...values });
            if (next) {
                const prev = values;
                values = next;
                const result = fill();
                if (result) return result;
                values = prev;
            }
        }
        return null;
    }

    const solved = fill();
    if (!solved) {
        return generateFullSolution(gridSize, seed + 1);
    }
    return gridFromValuesMap(solved, comps);
}

function mulberry32(seed: number): () => number {
    let t = seed >>> 0;
    return () => {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    }
    return arr;
}
