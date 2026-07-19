import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { makeTestState } from '$lib/game/state/testStateFactory';
import {
    computeStateUpdateEffects,
    isLocalBuildHumActive
} from '$lib/client/gameSession/warfrontSession';

function addStructure(
    state: WarfrontState,
    owner: number,
    type: StructureState['type'],
    buildProgress: number
): StructureState {
    const hq = Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
    const structure: StructureState = {
        id: `s_test_${state.nextEntityId++}`,
        owner,
        type,
        x: hq.x + 120,
        y: hq.y,
        hp: STRUCTURE_TYPES[type].maxHp * Math.max(0.1, buildProgress),
        buildProgress,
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
        heading: 0,
        blockedCells: []
    };
    state.structures[structure.id] = structure;
    return structure;
}

function addEngineer(state: WarfrontState, owner: number, targetId: string, pathing: boolean): UnitState {
    const hq = Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
    const unit: UnitState = {
        id: `u_eng_${state.nextEntityId++}`,
        owner,
        type: 'engineer',
        x: hq.x + 40,
        y: hq.y,
        heading: 0,
        hp: 100,
        path: pathing ? [{ x: hq.x + 120, y: hq.y }] : null,
        orders: [{ kind: 'build', x: hq.x + 120, y: hq.y, targetId }],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('isLocalBuildHumActive', () => {
    it('is true when a local engineer is on-site building', () => {
        const state = makeTestState(1);
        const blueprint = addStructure(state, 0, 'factory', 0.2);
        addEngineer(state, 0, blueprint.id, false);
        expect(isLocalBuildHumActive(state, 0)).toBe(true);
    });

    it('is false while the engineer is still pathing to the site', () => {
        const state = makeTestState(1);
        const blueprint = addStructure(state, 0, 'factory', 0.2);
        addEngineer(state, 0, blueprint.id, true);
        expect(isLocalBuildHumActive(state, 0)).toBe(false);
    });

    it('is false for enemy engineers', () => {
        const state = makeTestState(2);
        const blueprint = addStructure(state, 1, 'factory', 0.2);
        addEngineer(state, 1, blueprint.id, false);
        expect(isLocalBuildHumActive(state, 0)).toBe(false);
    });
});

describe('computeStateUpdateEffects construction audio', () => {
    it('flags place when a local incomplete structure appears', () => {
        const prev = makeTestState(1);
        const next = structuredClone(prev);
        addStructure(next, 0, 'powerPlant', 0);
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playPlaceSound).toBe(true);
        expect(effects.buildHumActive).toBe(false);
    });

    it('flags build hum when a local engineer arrives on-site', () => {
        const prev = makeTestState(1);
        const blueprint = addStructure(prev, 0, 'factory', 0.1);
        const next = structuredClone(prev);
        addEngineer(next, 0, blueprint.id, false);
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.buildHumActive).toBe(true);
    });

    it('flags queue when a local factory queue grows', () => {
        const prev = makeTestState(1);
        const factory = addStructure(prev, 0, 'factory', 1);
        const next = structuredClone(prev);
        next.structures[factory.id]!.buildQueue = ['tank'];
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playQueueSound).toBe(true);
    });

    it('flags research start when a project is assigned', () => {
        const prev = makeTestState(1);
        const plant = addStructure(prev, 0, 'researchPlant', 1);
        const next = structuredClone(prev);
        next.structures[plant.id]!.researchProjectId = 'heavyVehicles';
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playResearchStartSound).toBe(true);
    });

    it('lists newly unlocked research projects', () => {
        const prev = makeTestState(1);
        const next = structuredClone(prev);
        next.research[0]!.unlocked = ['improvedExtraction', 'efficientPower'];
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playResearchCompleteSound).toBe(true);
        expect(effects.newlyUnlockedResearch).toEqual(['improvedExtraction', 'efficientPower']);
    });
});
