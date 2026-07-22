import { describe, expect, it } from 'vitest';
import { getComponents } from './components';
import { assign } from './propagation';
import { gridFromValuesMap, initialValuesMap, valuesMapFromGrid } from './values';
import { createEmptyGrid } from '../grid/grid';
import { cellKey } from '../grid/keys';

describe('values map bridge', () => {
    it('builds a full domain map for an empty grid', () => {
        const comps = getComponents(2);
        const values = valuesMapFromGrid(createEmptyGrid(4), comps);
        expect(values).not.toBeNull();
        expect(values![cellKey(0, 0)]!.size).toBe(4);
    });

    it('returns null for a contradictory grid', () => {
        const comps = getComponents(2);
        const grid = createEmptyGrid(4);
        grid[0]![0] = 1;
        grid[0]![1] = 1;
        expect(valuesMapFromGrid(grid, comps)).toBeNull();
    });

    it('round-trips a fully assigned values map to a grid', () => {
        const comps = getComponents(2);
        let values = initialValuesMap(comps);
        // A known valid 4x4 filling
        const filling: [number, number, number][] = [
            [0, 0, 1],
            [0, 1, 2],
            [0, 2, 3],
            [0, 3, 4],
            [1, 0, 3],
            [1, 1, 4],
            [1, 2, 1],
            [1, 3, 2],
            [2, 0, 2],
            [2, 1, 1],
            [2, 2, 4],
            [2, 3, 3],
            [3, 0, 4],
            [3, 1, 3],
            [3, 2, 2],
            [3, 3, 1]
        ];
        for (const [r, c, v] of filling) {
            const next = assign(comps, cellKey(r, c), v, values);
            expect(next).not.toBeNull();
            values = next!;
        }
        const grid = gridFromValuesMap(values, comps);
        expect(grid[0]).toEqual([1, 2, 3, 4]);
        expect(grid[3]).toEqual([4, 3, 2, 1]);
    });
});
