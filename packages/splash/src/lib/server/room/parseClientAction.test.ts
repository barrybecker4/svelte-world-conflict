import { describe, it, expect } from 'vitest';
import { parseClientAction } from './parseClientAction';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';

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

    it('accepts setPaintIndicator', () => {
        expect(
            parseClientAction({
                type: 'setPaintIndicator',
                slotIndex: 0,
                mode: 'build',
                cell: 42,
                active: true
            })
        ).toEqual({
            type: 'setPaintIndicator',
            slotIndex: 0,
            mode: 'build',
            cell: 42,
            active: true
        });
    });

    it('rejects invalid setPaintIndicator payloads', () => {
        expect(
            parseClientAction({
                type: 'setPaintIndicator',
                slotIndex: 0,
                mode: 'build',
                cell: -1,
                active: true
            })
        ).toBeNull();
        expect(
            parseClientAction({
                type: 'setPaintIndicator',
                slotIndex: 0,
                mode: 'build',
                cell: SPLASH_CONSTANTS.CONFIG.GRID_N.max * SPLASH_CONSTANTS.CONFIG.GRID_N.max,
                active: true
            })
        ).toBeNull();
        expect(
            parseClientAction({
                type: 'setPaintIndicator',
                slotIndex: 0,
                mode: 'build',
                cell: 1.5,
                active: true
            })
        ).toBeNull();
        expect(
            parseClientAction({
                type: 'setPaintIndicator',
                slotIndex: 0,
                mode: 'smash',
                cell: 1,
                active: true
            })
        ).toBeNull();
        expect(
            parseClientAction({
                type: 'setPaintIndicator',
                slotIndex: 0,
                mode: 'build',
                cell: 1,
                active: 'yes'
            })
        ).toBeNull();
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
                cells: [
                    SPLASH_CONSTANTS.CONFIG.GRID_N.max * SPLASH_CONSTANTS.CONFIG.GRID_N.max
                ]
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
