import { describe, expect, it } from 'vitest';
import { applyPlaceStructure } from '#lib/game/actions/placeStructure.js';
import { validatePlacement } from '#lib/game/simulation/map/placement.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';

function makePlayingState(): WarfrontState {
    const state = makeTestState(2);
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

function hqOf(state: WarfrontState, owner: number) {
    return Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
}

function findBuildSpot(state: WarfrontState): { x: number; y: number } {
    const hq = hqOf(state, 0);
    for (let r = 80; r < 400; r += 40) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
            const x = hq.x + Math.cos(a) * r;
            const y = hq.y + Math.sin(a) * r;
            if (validatePlacement(state, 'powerPlant', x, y).ok) return { x, y };
        }
    }
    throw new Error('No valid build spot found near HQ');
}

describe('applyPlaceStructure builders', () => {
    it('fails fast with no engineers — no blueprint and no blocked cells', () => {
        const state = makePlayingState();
        for (const id of Object.keys(state.units)) {
            if (state.units[id]!.owner === 0) delete state.units[id];
        }
        const spot = findBuildSpot(state);
        const structuresBefore = Object.keys(state.structures).length;
        const walkableBefore = state.arena.walkable;

        const placed = applyPlaceStructure(state, 0, 'powerPlant', spot.x, spot.y, [], false);

        expect(placed).toBeNull();
        expect(Object.keys(state.structures)).toHaveLength(structuresBefore);
        expect(state.arena.walkable).toBe(walkableBefore);
    });
});

describe('replacing an engineer queue', () => {
    function findSpots(state: WarfrontState, count: number): Array<{ x: number; y: number }> {
        const hq = hqOf(state, 0);
        const spots: Array<{ x: number; y: number }> = [];
        for (let r = 120; r < 600 && spots.length < count; r += 90) {
            for (let a = 0; a < Math.PI * 2 && spots.length < count; a += Math.PI / 4) {
                const x = hq.x + Math.cos(a) * r;
                const y = hq.y + Math.sin(a) * r;
                if (!validatePlacement(state, 'powerPlant', x, y).ok) continue;
                if (spots.some(s => Math.hypot(s.x - x, s.y - y) < 120)) continue;
                spots.push({ x, y });
            }
        }
        if (spots.length < count) throw new Error('Not enough build spots');
        return spots;
    }

    function setup() {
        const state = makePlayingState();
        const engineer = Object.values(state.units).find(u => u.owner === 0 && u.type === 'engineer')!;
        for (const u of Object.values(state.units)) {
            if (u.owner === 0 && u.id !== engineer.id) delete state.units[u.id];
        }
        return { state, engineer };
    }

    it('removes never-started blueprints dropped by a non-queued placement', () => {
        const { state, engineer } = setup();
        const [a, b, c] = findSpots(state, 3);
        const first = applyPlaceStructure(state, 0, 'powerPlant', a!.x, a!.y, [engineer.id], false)!;
        const queued = applyPlaceStructure(state, 0, 'powerPlant', b!.x, b!.y, [engineer.id], true)!;
        expect(engineer.orders).toHaveLength(2);

        const replacement = applyPlaceStructure(state, 0, 'powerPlant', c!.x, c!.y, [engineer.id], false)!;

        expect(engineer.orders.map(o => o.targetId)).toEqual([replacement.id]);
        expect(state.structures[first.id]).toBeUndefined();
        expect(state.structures[queued.id]).toBeUndefined();
        expect(validatePlacement(state, 'powerPlant', a!.x, a!.y).ok).toBe(true);
    });

    it('keeps a dropped blueprint that construction already started on', () => {
        const { state, engineer } = setup();
        const [a, b] = findSpots(state, 2);
        const started = applyPlaceStructure(state, 0, 'powerPlant', a!.x, a!.y, [engineer.id], false)!;
        started.buildProgress = 0.2;

        applyPlaceStructure(state, 0, 'powerPlant', b!.x, b!.y, [engineer.id], false);

        expect(state.structures[started.id]).toBeDefined();
    });

    it('keeps a dropped blueprint another engineer is still assigned to', () => {
        const { state, engineer } = setup();
        const helper = { ...engineer, id: 'u_helper', orders: [] };
        state.units[helper.id] = helper;
        const [a, b] = findSpots(state, 2);
        const shared = applyPlaceStructure(state, 0, 'powerPlant', a!.x, a!.y, [engineer.id, helper.id], false)!;

        applyPlaceStructure(state, 0, 'powerPlant', b!.x, b!.y, [engineer.id], false);

        expect(state.structures[shared.id]).toBeDefined();
    });
});
