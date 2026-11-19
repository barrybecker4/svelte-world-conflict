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
