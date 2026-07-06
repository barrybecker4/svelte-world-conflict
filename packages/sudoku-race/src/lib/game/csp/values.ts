import { baseSizeToGridSize, cellKey, parseCellKey } from '../grid/keys';
import { createEmptyGrid } from '../grid/grid';
import type { GridComponents, ValuesMap } from './types';
import { assign } from './propagation';

export function initialValuesMap(comps: GridComponents): ValuesMap {
    const values: ValuesMap = {};
    for (const key of comps.allCells) {
        values[key] = new Set(comps.digits);
    }
    return values;
}

export function valuesMapFromGrid(grid: number[][], comps: GridComponents): ValuesMap | null {
    let values = initialValuesMap(comps);
    for (let r = 0; r < comps.edgeLength; r++) {
        for (let c = 0; c < comps.edgeLength; c++) {
            const v = grid[r]![c]!;
            if (v !== 0) {
                const next = assign(comps, cellKey(r, c), v, values);
                if (!next) return null;
                values = next;
            }
        }
    }
    return values;
}

export function gridFromValuesMap(values: ValuesMap, comps: GridComponents): number[][] {
    const grid = createEmptyGrid(baseSizeToGridSize(comps.baseSize));
    for (const key of comps.allCells) {
        const candidates = values[key];
        if (candidates && candidates.size === 1) {
            const [r, c] = parseCellKey(key);
            grid[r]![c] = [...candidates][0]!;
        }
    }
    return grid;
}
