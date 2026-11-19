import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { makeStructureState } from '#lib/game/actions/makeStructureState.js';
import { effectiveStructureMaxHp } from '#lib/game/research/researchEffects.js';
import { SpatialHash } from '#lib/game/simulation/spatialHash.js';
import { stepBuildOrder } from '#lib/game/simulation/units/unitBuild.js';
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

function addCompleteTower(state: WarfrontState, owner: number, x: number, y: number): StructureState {
    const unlocked = state.research[owner]?.unlocked ?? [];
    const structure = makeStructureState({
        id: `s_${state.nextEntityId++}`,
        owner,
        type: 'tower',
        x,
        y,
        hp: effectiveStructureMaxHp('tower', unlocked),
        buildProgress: 1
    });
    state.structures[structure.id] = structure;
    return structure;
}

describe('stepBuildOrder assist completion', () => {
    it('uses the target owner research for max HP, not the builder', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;

        // Owner has no structure-health research; ally builder does.
        state.research[0]!.unlocked = [];
        state.research[1]!.unlocked = ['structureHealth'];

        const tower = addCompleteTower(state, 0, 400, 400);
        expect(tower.hp).toBe(STRUCTURE_TYPES.tower.maxHp);
        expect(effectiveStructureMaxHp('tower', state.research[1]!.unlocked)).toBeGreaterThan(
            tower.hp
        );

        const eng = addUnit(state, {
            owner: 1,
            type: 'engineer',
            x: tower.x,
            y: tower.y
        });
        eng.orders = [{ kind: 'assist', x: tower.x, y: tower.y, targetId: tower.id }];

        const hash = new SpatialHash(state.arena.width);
        hash.insert(eng);
        hash.insert(tower);
        stepBuildOrder(state, eng, hash, 0.1);

        expect(eng.orders).toHaveLength(0);
    });
});
