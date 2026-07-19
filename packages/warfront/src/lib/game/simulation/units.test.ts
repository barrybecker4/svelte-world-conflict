import { describe, expect, it } from 'vitest';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { engageOrChase } from '$lib/game/simulation/units';
import { SpatialHash } from '$lib/game/simulation/spatialHash';
import { makeTestState } from '$lib/game/state/testStateFactory';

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
        ...partial
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('engageOrChase', () => {
    it('fires when the target is in range', () => {
        const state = makeTestState(2);
        const shooter = addUnit(state, { owner: 0, type: 'tank', x: 100, y: 100 });
        const target = addUnit(state, { owner: 1, type: 'scout', x: 120, y: 100 });
        shooter.targetId = target.id;
        const hpBefore = target.hp;
        const hash = new SpatialHash(64);
        hash.insert(shooter);
        hash.insert(target);

        const acted = engageOrChase(state, shooter, hash, 0.1, UNIT_TYPES.tank.weaponRange, true);

        expect(acted).toBe(true);
        expect(target.hp).toBeLessThan(hpBefore);
        expect(shooter.fireCooldown).toBeGreaterThan(0);
    });

    it('clears target without chasing when chaseOutOfRange is false', () => {
        const state = makeTestState(2);
        const shooter = addUnit(state, { owner: 0, type: 'tank', x: 100, y: 100 });
        const target = addUnit(state, { owner: 1, type: 'scout', x: 500, y: 100 });
        shooter.targetId = target.id;
        const hash = new SpatialHash(64);
        hash.insert(shooter);
        hash.insert(target);

        const acted = engageOrChase(state, shooter, hash, 0.1, UNIT_TYPES.tank.weaponRange, false);

        expect(acted).toBe(false);
        expect(shooter.targetId).toBeNull();
        expect(target.hp).toBe(UNIT_TYPES.scout.maxHp);
    });
});
