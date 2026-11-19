import { describe, expect, it } from 'vitest';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import { acquireTarget } from '#lib/game/simulation/combat/combat.js';
import { buildSpatialHash } from '#lib/game/simulation/spatialHash.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

describe('acquireTarget teams', () => {
    it('does not target allied units', () => {
        const state = makeTestState(3);
        state.phase = 'playing';
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        state.players[2]!.teamId = 1;

        const hq0 = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        // Clear nearby hostiles from default spawn clutter by moving an ally scout next to player 0.
        const ally = {
            id: 'u_ally_scout',
            owner: 1,
            type: 'scout' as const,
            x: hq0.x + 30,
            y: hq0.y,
            heading: 0,
            hp: UNIT_TYPES.scout.maxHp,
            path: null,
            orders: [],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0
        };
        state.units[ally.id] = ally;

        const enemy = {
            id: 'u_enemy_scout',
            owner: 2,
            type: 'scout' as const,
            x: hq0.x + 40,
            y: hq0.y,
            heading: 0,
            hp: UNIT_TYPES.scout.maxHp,
            path: null,
            orders: [],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0
        };
        state.units[enemy.id] = enemy;

        const hash = buildSpatialHash(state);
        expect(acquireTarget(state, hash, hq0.x, hq0.y, 0, 120)).toBe(enemy.id);
    });
});
