import { describe, expect, it } from 'vitest';
import { recallGroup, saveGroup } from '$lib/client/input/commands/controlGroups';
import {
    applyClickSelect,
    applyLassoSelect,
    DOUBLE_CLICK_MS,
    emptyGroundIntent,
    type ClickSelectMemory,
    viewWorldBounds
} from '$lib/client/input/pointer/pointerSelection';
import { SecondaryGesture } from '$lib/client/input/pointer/secondaryGesture';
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

    it('primary pointerdown clears sticky secondaryArmed', () => {
        const g = new SecondaryGesture();
        g.armSecondary();
        expect(g.secondaryArmed).toBe(true);
        g.onPointerDown(false);
        expect(g.secondaryArmed).toBe(false);
        expect(g.shouldIgnoreClick()).toBe(false);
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

    it('emptyGroundIntent: shift clears; units move; structures rally', () => {
        const state = makeTestState(1);
        const unitId = Object.keys(state.units)[0]!;
        const hqId = Object.keys(state.structures)[0]!;
        expect(emptyGroundIntent(state, new Set([unitId]), true, 1000, 0)).toEqual({ kind: 'clear' });
        expect(emptyGroundIntent(state, new Set([unitId]), false, 1000, 0)).toEqual({
            kind: 'move'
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

    it('applyClickSelect toggles on shift and selects same type on double-click', () => {
        const state = makeTestState(1);
        const units = Object.values(state.units).filter(u => u.owner === 0 && u.type === 'engineer');
        expect(units.length).toBeGreaterThanOrEqual(2);
        units[0]!.x = 100;
        units[0]!.y = 100;
        units[1]!.x = 120;
        units[1]!.y = 110;

        const memory: ClickSelectMemory = {
            lastClickAt: Number.NEGATIVE_INFINITY,
            lastClickId: null,
            lastClickUnitType: null
        };
        const camera = { x: 100, y: 100, zoom: 1 };

        const first = applyClickSelect(
            state,
            new Set(),
            100,
            100,
            0,
            null,
            false,
            1000,
            memory,
            camera,
            800,
            600
        );
        expect([...first]).toEqual([units[0]!.id]);
        expect(memory.lastClickId).toBe(units[0]!.id);
        expect(memory.lastClickUnitType).toBe('engineer');

        const toggled = applyClickSelect(
            state,
            first,
            100,
            100,
            0,
            null,
            true,
            1000 + DOUBLE_CLICK_MS + 1,
            memory,
            camera,
            800,
            600
        );
        expect(toggled.has(units[0]!.id)).toBe(false);

        memory.lastClickAt = 2000;
        memory.lastClickId = units[0]!.id;
        memory.lastClickUnitType = 'engineer';
        const sameType = applyClickSelect(
            state,
            new Set([units[0]!.id]),
            120,
            110,
            0,
            null,
            false,
            2000 + 50,
            memory,
            camera,
            800,
            600
        );
        expect(sameType.size).toBeGreaterThanOrEqual(2);
        expect(sameType.has(units[0]!.id)).toBe(true);
        expect(sameType.has(units[1]!.id)).toBe(true);
    });
});
