import { afterEach, describe, expect, it } from 'vitest';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import {
    endPathfindBudgetForTests,
    getPathfindStats,
    runWithPathfindBudget,
    setUnitDestination
} from '#lib/game/simulation/units/movement.js';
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

describe('pathfind budget (movement)', () => {
    afterEach(() => {
        endPathfindBudgetForTests();
    });

    it('allows unlimited destination searches outside a tick', () => {
        endPathfindBudgetForTests();
        const state = makeTestState(1);
        const unit = addUnit(state, { owner: 0, type: 'tank', x: 200, y: 200 });
        for (let i = 0; i < 40; i++) {
            setUnitDestination(state, unit, 400 + i, 200);
            expect(unit.path).not.toBeNull();
        }
    });

    it('defers A* when the tick budget is exhausted; force still paths', () => {
        const state = makeTestState(1);
        const units = Array.from({ length: 4 }, (_, i) =>
            addUnit(state, { owner: 0, type: 'tank', x: 200 + i * 10, y: 200 })
        );

        runWithPathfindBudget(() => {
            for (let i = 0; i < 3; i++) {
                setUnitDestination(state, units[i]!, 500, 200);
                expect(units[i]!.path).not.toBeNull();
            }
            setUnitDestination(state, units[3]!, 500, 200);
            expect(units[3]!.path).toBeNull();
            expect(getPathfindStats().budgetHits).toBe(1);

            setUnitDestination(state, units[3]!, 500, 200, { force: true });
            expect(units[3]!.path).not.toBeNull();
        }, 3);
    });

    it('runWithPathfindBudget ends the budget even when fn throws', () => {
        expect(() =>
            runWithPathfindBudget(() => {
                throw new Error('boom');
            })
        ).toThrow('boom');
        expect(getPathfindStats().inTick).toBe(false);

        const state = makeTestState(1);
        const unit = addUnit(state, { owner: 0, type: 'tank', x: 200, y: 200 });
        setUnitDestination(state, unit, 400, 200);
        expect(unit.path).not.toBeNull();
    });
});
