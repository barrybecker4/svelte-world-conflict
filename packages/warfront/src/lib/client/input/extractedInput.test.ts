import { describe, expect, it } from 'vitest';
import { recallGroup, saveGroup } from '$lib/client/input/controlGroups';
import {
    applyLassoSelect,
    emptyGroundIntent,
    viewWorldBounds
} from '$lib/client/input/pointerSelection';
import { SecondaryGesture } from '$lib/client/input/secondaryGesture';
import { makeTestState } from '$lib/game/state/testStateFactory';

describe('SecondaryGesture', () => {
    it('allows only one command per gesture', () => {
        const g = new SecondaryGesture();
        g.onPointerDown(true);
        expect(g.tryConsume()).toBe(true);
        expect(g.tryConsume()).toBe(false);
        expect(g.suppressNextClick).toBe(true);
    });

    it('reopens on the next pointerdown', () => {
        const g = new SecondaryGesture();
        g.onPointerDown(true);
        expect(g.tryConsume()).toBe(true);
        g.onPointerDown(true);
        expect(g.tryConsume()).toBe(true);
    });
});

describe('controlGroups', () => {
    it('recalls living units only', () => {
        const state = makeTestState(1);
        const id = Object.keys(state.units)[0]!;
        const groups = new Map<number, string[]>();
        saveGroup(groups, 1, [id, 'dead-id']);
        expect([...recallGroup(groups, 1, state)]).toEqual([id]);
        delete state.units[id];
        expect(recallGroup(groups, 1, state).size).toBe(0);
    });
});

describe('pointerSelection helpers', () => {
    it('viewWorldBounds scales with zoom', () => {
        expect(viewWorldBounds({ x: 100, y: 200, zoom: 2 }, 800, 600)).toEqual({
            minX: 100 - 200,
            minY: 200 - 150,
            maxX: 100 + 200,
            maxY: 200 + 150
        });
    });

    it('emptyGroundIntent: shift clears; units attack-move; structures rally', () => {
        const state = makeTestState(1);
        const unitId = Object.keys(state.units)[0]!;
        const hqId = Object.keys(state.structures)[0]!;
        expect(emptyGroundIntent(state, new Set([unitId]), true, 1000, 0)).toEqual({ kind: 'clear' });
        expect(emptyGroundIntent(state, new Set([unitId]), false, 1000, 0)).toEqual({
            kind: 'attackMove'
        });
        expect(emptyGroundIntent(state, new Set([hqId]), false, 1000, 0)).toEqual({ kind: 'rally' });
        expect(emptyGroundIntent(state, new Set([unitId]), false, 1000, 900)).toEqual({
            kind: 'clear'
        });
    });

    it('applyLassoSelect replaces selection unless shift', () => {
        const state = makeTestState(1);
        const units = Object.values(state.units).filter(u => u.owner === 0);
        units[0]!.x = 10;
        units[0]!.y = 10;
        units[1]!.x = 20;
        units[1]!.y = 20;
        const prior = new Set([units[0]!.id]);
        const replaced = applyLassoSelect(
            state,
            prior,
            { x: 15, y: 15 },
            { x: 25, y: 25 },
            0,
            false
        );
        expect(replaced.has(units[1]!.id)).toBe(true);
        expect(replaced.has(units[0]!.id)).toBe(false);
    });
});
