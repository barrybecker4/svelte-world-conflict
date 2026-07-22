import { describe, expect, it } from 'vitest';
import { getComponents, getComponentsForGridSize } from './components';
import { cellKey } from '../grid/keys';

describe('getComponents', () => {
    it('builds 27 units for 9x9', () => {
        const comps = getComponentsForGridSize(9);
        expect(comps.edgeLength).toBe(9);
        expect(comps.units).toHaveLength(27);
        expect(comps.allCells).toHaveLength(81);
        expect(comps.digits).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    });

    it('lists exactly 3 units per cell in unitsByCell', () => {
        const comps = getComponents(3);
        const key = cellKey(0, 0);
        expect(comps.unitsByCell[key]).toHaveLength(3);
    });

    it('gives a corner cell 20 peers on 9x9', () => {
        const comps = getComponents(3);
        expect(comps.peers[cellKey(0, 0)]!.size).toBe(20);
    });
});
