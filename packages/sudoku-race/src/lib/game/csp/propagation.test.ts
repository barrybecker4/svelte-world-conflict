import { describe, expect, it } from 'vitest';
import { getComponents } from './components';
import { assign, eliminate } from './propagation';
import { initialValuesMap } from './values';
import { cellKey } from '../grid/keys';
import type { ValuesMap } from './types';

describe('assign / eliminate', () => {
    it('removes an assigned digit from peers', () => {
        const comps = getComponents(2);
        const values = initialValuesMap(comps);
        const next = assign(comps, cellKey(0, 0), 1, values);
        expect(next).not.toBeNull();
        expect(next![cellKey(0, 1)]!.has(1)).toBe(false);
        expect(next![cellKey(1, 0)]!.has(1)).toBe(false);
        expect([...next![cellKey(0, 0)]!]).toEqual([1]);
    });

    it('returns null on contradiction', () => {
        const comps = getComponents(2);
        let values = initialValuesMap(comps);
        values = assign(comps, cellKey(0, 0), 1, values)!;
        expect(assign(comps, cellKey(0, 1), 1, values)).toBeNull();
    });

    it('forces naked single using updated domains after eliminate', () => {
        // 4x4: in row 0, only (0,0) and (0,1) still allow digit 1.
        // Eliminate 1 from (0,0) → places in that row become {(0,1)} → assign.
        const comps = getComponents(2);
        const values: ValuesMap = initialValuesMap(comps);
        values[cellKey(0, 2)] = new Set([2, 3, 4]);
        values[cellKey(0, 3)] = new Set([2, 3, 4]);

        const next = eliminate(comps, cellKey(0, 0), 1, values);
        expect(next).not.toBeNull();
        expect([...next![cellKey(0, 1)]!]).toEqual([1]);
        expect(next![cellKey(0, 0)]!.has(1)).toBe(false);
    });
});
