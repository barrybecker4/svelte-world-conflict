import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import { computeVision, isPointVisible } from '#lib/game/simulation/map/vision.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

describe('vision', () => {
    it('reveals cells around owned units within vision range', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        // Clear structures so only the placed unit contributes vision.
        for (const id of Object.keys(state.structures)) {
            if (state.structures[id]!.owner === 0) delete state.structures[id];
        }
        for (const id of Object.keys(state.units)) {
            if (state.units[id]!.owner === 0) delete state.units[id];
        }
        const unit = {
            id: 'u_vis',
            owner: 0,
            type: 'scout' as const,
            x: 400,
            y: 400,
            heading: 0,
            hp: UNIT_TYPES.scout.maxHp,
            path: null,
            orders: [],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0,
            holdFire: false
        };
        state.units[unit.id] = unit;
        const range = UNIT_TYPES.scout.visionRange;
        const grid = computeVision(state, 0);

        expect(isPointVisible(grid, unit.x, unit.y)).toBe(true);
        expect(isPointVisible(grid, unit.x + range * 0.5, unit.y)).toBe(true);
        expect(isPointVisible(grid, unit.x + range + 80, unit.y)).toBe(false);
    });

    it('reveals cells around completed owned structures', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        const range = STRUCTURE_TYPES.hq.visionRange;
        const grid = computeVision(state, 0);

        expect(isPointVisible(grid, hq.x, hq.y)).toBe(true);
        expect(isPointVisible(grid, hq.x + range * 0.4, hq.y)).toBe(true);
    });

    it('rejects points outside the arena', () => {
        const state = makeTestState(1);
        const grid = computeVision(state, 0);
        expect(isPointVisible(grid, -10, -10)).toBe(false);
        expect(isPointVisible(grid, state.arena.width + 50, state.arena.height + 50)).toBe(false);
    });

    it('shares vision with teammates', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        for (const id of Object.keys(state.structures)) {
            if (state.structures[id]!.owner === 0) delete state.structures[id];
        }
        for (const id of Object.keys(state.units)) {
            delete state.units[id];
        }
        const allyScout = {
            id: 'u_ally',
            owner: 1,
            type: 'scout' as const,
            x: 400,
            y: 400,
            heading: 0,
            hp: UNIT_TYPES.scout.maxHp,
            path: null,
            orders: [],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0,
            holdFire: false
        };
        state.units[allyScout.id] = allyScout;
        const grid = computeVision(state, 0);
        expect(isPointVisible(grid, allyScout.x, allyScout.y)).toBe(true);
    });
});
