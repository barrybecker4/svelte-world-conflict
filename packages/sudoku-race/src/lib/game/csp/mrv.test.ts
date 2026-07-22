import { describe, expect, it } from 'vitest';
import { getComponents } from './components';
import { findMrvCell } from './mrv';
import { initialValuesMap } from './values';
import { cellKey } from '../grid/keys';

describe('findMrvCell', () => {
    it('picks the undecided cell with the smallest domain', () => {
        const comps = getComponents(2);
        const values = initialValuesMap(comps);
        values[cellKey(0, 0)] = new Set([1, 2]);
        values[cellKey(0, 1)] = new Set([1, 2, 3]);
        // leave others at size 4

        const best = findMrvCell(comps, values);
        expect(best).toEqual({ key: cellKey(0, 0), size: 2 });
    });

    it('returns null when every cell is assigned', () => {
        const comps = getComponents(2);
        const values = initialValuesMap(comps);
        for (const key of comps.allCells) {
            values[key] = new Set([1]);
        }
        expect(findMrvCell(comps, values)).toBeNull();
    });
});
