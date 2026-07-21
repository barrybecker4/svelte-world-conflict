import type { GridSize } from '../constants';
import type { BaseSize } from '../grid/keys';
import type { GridComponents, ValuesMap } from '../csp/types';
import { assign } from '../csp/propagation';
import { getComponents, getComponentsForGridSize } from '../csp/components';
import { gridFromValuesMap, initialValuesMap, valuesMapFromGrid } from '../csp/values';
import { findMrvCell } from '../csp/mrv';
import { mulberry32, shuffle } from './rng';

export function search(comps: GridComponents, values: ValuesMap): ValuesMap | null {
    const best = findMrvCell(comps, values);
    if (!best) return values;

    for (const value of values[best.key]!) {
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
    const best = findMrvCell(comps, values);
    if (!best) return 1;

    let count = 0;
    for (const value of values[best.key]!) {
        const next = assign(comps, best.key, value, { ...values });
        if (next) {
            count += countSearch(comps, next, limit);
            if (count >= limit) return count;
        }
    }
    return count;
}

export function generateFullSolution(gridSize: GridSize, seed: number): number[][] {
    const comps = getComponentsForGridSize(gridSize);
    let values = initialValuesMap(comps);
    const rng = mulberry32(seed);

    function fill(): ValuesMap | null {
        const best = findMrvCell(comps, values);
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
        throw new Error(`Failed to generate full sudoku solution for gridSize=${gridSize} seed=${seed}`);
    }
    return gridFromValuesMap(solved, comps);
}
