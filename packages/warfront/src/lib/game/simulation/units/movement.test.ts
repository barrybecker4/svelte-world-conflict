import { describe, expect, it } from 'vitest';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { setUnitDestination, stepIdleSeparation, stepUnitMovement } from '$lib/game/simulation/units/movement';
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
        holdFire: false,
        ...partial
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('movement', () => {
    it('advances along a path toward the destination', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const unit = addUnit(state, { owner: 0, type: 'tank', x: 200, y: 200 });
        setUnitDestination(state, unit, 400, 200);
        expect(unit.path).not.toBeNull();
        expect(unit.path!.length).toBeGreaterThan(0);

        const hash = new SpatialHash(64);
        hash.insert(unit);
        const xBefore = unit.x;
        for (let i = 0; i < 5; i++) {
            stepUnitMovement(state, unit, hash, 0.1);
        }
        expect(unit.x).toBeGreaterThan(xBefore);
    });

    it('nudges overlapping idle units apart', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const a = addUnit(state, { owner: 0, type: 'tank', x: 300, y: 300 });
        const b = addUnit(state, { owner: 0, type: 'tank', x: 300, y: 300 });
        const hash = new SpatialHash(64);
        hash.insert(a);
        hash.insert(b);

        stepIdleSeparation(state, a, hash, 0.1);
        stepIdleSeparation(state, b, hash, 0.1);

        expect(a.x !== 300 || a.y !== 300 || b.x !== 300 || b.y !== 300).toBe(true);
    });
});
