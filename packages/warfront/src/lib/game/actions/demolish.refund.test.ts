import { describe, expect, it } from 'vitest';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { applyClearQueue } from '#lib/game/actions/commanderOrders.js';
import { applyDemolish, unitDemolishValueFraction } from '#lib/game/actions/demolish.js';
import { makeStructureState } from '#lib/game/actions/makeStructureState.js';
import { effectiveUnitMaxHp } from '#lib/game/research/researchEffects.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function makePlayingState(): WarfrontState {
    const state = makeTestState(2);
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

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

describe('demolish refunds', () => {
    it('scales unit refund by effective max HP after health research', () => {
        const state = makePlayingState();
        state.research[0]!.unlocked = ['landHealth1'];
        const maxHp = effectiveUnitMaxHp('tank', state.research[0]!.unlocked);
        expect(maxHp).toBeGreaterThan(UNIT_TYPES.tank.maxHp);

        const tank = addUnit(state, { owner: 0, type: 'tank', x: 200, y: 200, hp: maxHp });
        expect(unitDemolishValueFraction(state, tank)).toBe(1);

        const massBefore = state.economies[0]!.mass;
        applyDemolish(state, 0, [tank.id], []);
        const expected = UNIT_TYPES.tank.massCost * WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE;
        expect(state.economies[0]!.mass).toBeCloseTo(massBefore + expected);
        expect(state.units[tank.id]).toBeUndefined();
    });

    it('refunds incomplete structures by buildProgress', () => {
        const state = makePlayingState();
        const structure: StructureState = makeStructureState({
            id: `s_${state.nextEntityId++}`,
            owner: 0,
            type: 'powerPlant',
            x: 300,
            y: 300,
            hp: 10,
            buildProgress: 0.5
        });
        state.structures[structure.id] = structure;
        const massBefore = state.economies[0]!.mass;

        applyDemolish(state, 0, [], [structure.id]);

        const expected =
            STRUCTURE_TYPES.powerPlant.massCost * 0.5 * WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE;
        expect(state.economies[0]!.mass).toBeCloseTo(massBefore + expected);
    });

    it('clearQueue refunds in-progress production then clears', () => {
        const state = makePlayingState();
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        hq.buildQueue = ['engineer'];
        hq.production = { unitType: 'engineer', progress: 0.5 };
        const massBefore = state.economies[0]!.mass;
        const energyBefore = state.economies[0]!.energy;

        applyClearQueue(state, 0, hq.id);

        const rate = WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE;
        expect(hq.buildQueue).toHaveLength(0);
        expect(hq.production).toBeNull();
        expect(state.economies[0]!.mass).toBeCloseTo(
            massBefore + UNIT_TYPES.engineer.massCost * 0.5 * rate
        );
        expect(state.economies[0]!.energy).toBeCloseTo(
            energyBefore + UNIT_TYPES.engineer.energyCost * 0.5 * rate
        );
    });
});
