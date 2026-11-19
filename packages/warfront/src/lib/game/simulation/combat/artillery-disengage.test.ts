import { describe, expect, it } from 'vitest';
import { reduceWarfront } from '#lib/game/actions/reduce.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { simulateTick } from '#lib/game/simulation/tick.js';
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
        ...partial
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('mobile artillery disengage', () => {
    it('Stop ceases fire while an enemy remains in weapon range', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        const truck = addUnit(state, { owner: 0, type: 'rocketTruck', x: 200, y: 200 });
        addUnit(state, { owner: 1, type: 'tank', x: 200 + 200, y: 200 });
        truck.orders = [{ kind: 'attack', x: 400, y: 200, targetId: Object.keys(state.units).find(id => state.units[id]!.owner === 1)! }];
        truck.targetId = truck.orders[0]!.targetId!;

        reduceWarfront(state, { type: 'stop', slotIndex: 0, unitIds: [truck.id] });
        expect(truck.orders).toEqual([]);
        expect(truck.targetId).toBeNull();
        expect(truck.holdFire).toBe(true);

        for (let i = 0; i < 30; i++) {
            simulateTick(state);
            expect(truck.targetId).toBeNull();
            expect(truck.holdFire).toBe(true);
        }

        expect(state.projectiles.filter(p => p.owner === 0).length).toBe(0);
    });

    it('attack-move stalls on enemies in range; move order retreats past them', () => {
        const attackState = makeTestState(2);
        attackState.phase = 'playing';
        const amTruck = addUnit(attackState, { owner: 0, type: 'rocketTruck', x: 200, y: 200 });
        addUnit(attackState, { owner: 1, type: 'tank', x: 350, y: 200 });
        reduceWarfront(attackState, {
            type: 'command',
            slotIndex: 0,
            unitIds: [amTruck.id],
            order: { kind: 'attackMove', x: 50, y: 200 },
            queue: false
        });
        for (let i = 0; i < 40; i++) simulateTick(attackState);
        // Attack-move prioritizes engagement — unit stays near the fight.
        expect(Math.abs(amTruck.x - 200)).toBeLessThan(30);

        const moveState = makeTestState(2);
        moveState.phase = 'playing';
        const mvTruck = addUnit(moveState, { owner: 0, type: 'rocketTruck', x: 200, y: 200 });
        addUnit(moveState, { owner: 1, type: 'tank', x: 350, y: 200 });
        reduceWarfront(moveState, {
            type: 'command',
            slotIndex: 0,
            unitIds: [mvTruck.id],
            order: { kind: 'move', x: 50, y: 200 },
            queue: false
        });
        const startX = mvTruck.x;
        for (let i = 0; i < 40; i++) simulateTick(moveState);
        expect(mvTruck.x).toBeLessThan(startX - 5);
    });
});
