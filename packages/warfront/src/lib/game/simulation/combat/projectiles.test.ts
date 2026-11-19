import { describe, expect, it } from 'vitest';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { stepProjectiles } from '#lib/game/simulation/combat/projectiles.js';
import { SpatialHash } from '#lib/game/simulation/spatialHash.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function addUnit(
    state: WarfrontState,
    partial: Partial<UnitState> & Pick<UnitState, 'owner' | 'type' | 'x' | 'y'>
): UnitState {
    const unit: UnitState = {
        id: `u_${state.nextEntityId++}`,
        heading: 0,
        hp: UNIT_TYPES[partial.type].maxHp,
        path: null,
        orders: [],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false,
        ...partial
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('stepProjectiles', () => {
    it('damages enemies on impact with distance falloff and skips friendlies', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        const enemy = addUnit(state, { owner: 1, type: 'scout', x: 400, y: 400 });
        const friend = addUnit(state, { owner: 0, type: 'scout', x: 405, y: 400 });
        const enemyHp = enemy.hp;
        const friendHp = friend.hp;

        state.projectiles.push({
            id: 'p_1',
            owner: 0,
            x: 200,
            y: 400,
            startX: 200,
            startY: 400,
            targetX: 400,
            targetY: 400,
            ticksTotal: 2,
            ticksElapsed: 0,
            damage: 40,
            aoe: 60,
            style: 'shell'
        });

        const hash = new SpatialHash(64);
        hash.insert(enemy);
        hash.insert(friend);

        stepProjectiles(state, hash);
        expect(state.projectiles).toHaveLength(1);
        expect(enemy.hp).toBe(enemyHp);

        stepProjectiles(state, hash);
        expect(state.projectiles).toHaveLength(0);
        expect(enemy.hp).toBeLessThan(enemyHp);
        expect(friend.hp).toBe(friendHp);
        expect(state.explosions.length).toBeGreaterThan(0);
    });

    it('advances flight faster at higher game speed', () => {
        const state = makeTestState(2, { gameSpeed: 2 });
        state.phase = 'playing';

        state.projectiles.push({
            id: 'p_fast',
            owner: 0,
            x: 0,
            y: 0,
            startX: 0,
            startY: 0,
            targetX: 100,
            targetY: 0,
            ticksTotal: 4,
            ticksElapsed: 0,
            damage: 10,
            aoe: 1,
            style: 'shell'
        });

        const hash = new SpatialHash(64);
        stepProjectiles(state, hash);
        expect(state.projectiles).toHaveLength(1);
        expect(state.projectiles[0]!.ticksElapsed).toBe(2);
        expect(state.projectiles[0]!.x).toBe(50);

        stepProjectiles(state, hash);
        expect(state.projectiles).toHaveLength(0);
    });
});
