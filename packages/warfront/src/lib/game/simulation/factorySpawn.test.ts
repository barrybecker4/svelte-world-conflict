import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { runEconomy } from '$lib/game/simulation/economy';
import { isAtUnitCap } from '$lib/game/simulation/factorySpawn';
import { makeTestState } from '$lib/game/state/testStateFactory';
import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';

function addCompletedStructure(state: WarfrontState, owner: number, type: StructureState['type']): StructureState {
    const hq = Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
    const structure: StructureState = {
        id: `s_test_${state.nextEntityId++}`,
        owner,
        type,
        x: hq.x + 100,
        y: hq.y,
        hp: STRUCTURE_TYPES[type].maxHp,
        buildProgress: 1,
        buildQueue: [],
        production: null,
        autoBuild: null,
        rallyX: null,
        rallyY: null,
        mineId: null,
        researchProjectId: null,
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false,
        heading: 0,
        blockedCells: [],
        shieldPool: 0,
        shieldQuietTicks: 0
    };
    state.structures[structure.id] = structure;
    return structure;
}

describe('factory unit-cap hold', () => {
    it('holds finished production at the cap until a slot frees', () => {
        const state = makeTestState(1);
        const owned = Object.values(state.units).filter(u => u.owner === 0);
        state.gameplaySettings.unitCap = owned.length;

        const factory = addCompletedStructure(state, 0, 'factory');
        factory.production = { unitType: 'scout', progress: 1 };
        state.economies[0]!.mass = WARFRONT_CONSTANTS.BASE_MASS_STORAGE;
        state.economies[0]!.energy = WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE;

        runEconomy(state, 1);

        expect(isAtUnitCap(state, 0)).toBe(true);
        expect(factory.production).toEqual({ unitType: 'scout', progress: 1 });
        expect(Object.values(state.units).filter(u => u.owner === 0)).toHaveLength(owned.length);

        // Free a slot by removing one unit.
        const victim = owned[0]!;
        delete state.units[victim.id];
        state.gameplaySettings.unitCap = owned.length; // still at previous cap count-1 + room for 1

        runEconomy(state, 1);

        expect(factory.production).toBeNull();
        expect(Object.values(state.units).some(u => u.type === 'scout' && u.owner === 0)).toBe(true);
    });

    it('clears invalid research assignments that lack prerequisites', () => {
        const state = makeTestState(1);
        const plant = addCompletedStructure(state, 0, 'researchPlant');
        plant.researchProjectId = 'advancedArtillery';
        state.research[0]!.unlocked = [];

        runEconomy(state, 1);

        expect(plant.researchProjectId).toBeNull();
        expect(state.research[0]!.unlocked).toEqual([]);
    });
});
