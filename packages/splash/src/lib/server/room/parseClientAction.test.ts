import { describe, it, expect } from 'vitest';
import { parseClientAction } from './parseClientAction';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';

describe('parseClientAction', () => {
    it('accepts paint with in-range cells', () => {
        expect(
            parseClientAction({ type: 'paint', slotIndex: 0, mode: 'build', cells: [40, 41] })
        ).toEqual({ type: 'paint', slotIndex: 0, mode: 'build', cells: [40, 41] });
    });

    it('accepts setPaintMode', () => {
        expect(parseClientAction({ type: 'setPaintMode', slotIndex: 1, mode: 'destroy' })).toEqual({
            type: 'setPaintMode',
            slotIndex: 1,
            mode: 'destroy'
        });
    });

    it('rejects empty cells, out-of-range cells, and non-integers', () => {
        expect(
            parseClientAction({ type: 'paint', slotIndex: 0, mode: 'build', cells: [] })
        ).toBeNull();
        expect(
            parseClientAction({
                type: 'paint',
                slotIndex: 0,
                mode: 'build',
                cells: [SPLASH_CONSTANTS.GRID_N * SPLASH_CONSTANTS.GRID_N]
            })
        ).toBeNull();
        expect(
            parseClientAction({ type: 'paint', slotIndex: 0, mode: 'build', cells: [1.5] })
        ).toBeNull();
    });

    it('rejects tickFrame and missing slotIndex', () => {
        expect(parseClientAction({ type: 'tickFrame' })).toBeNull();
        expect(parseClientAction({ type: 'paint', mode: 'build', cells: [1] })).toBeNull();
    });
});
