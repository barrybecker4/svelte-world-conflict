import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import { effectiveUnitMaxHp } from '#lib/game/research/researchEffects.js';
import {
    countCompletedResearchPlants,
    hasCompletedResearchPlant,
    queueResearchDrain,
    setResearchActive,
    shouldHideCommandPanelForResearchPlant,
    shouldOpenTechTreeForSelection
} from '#lib/game/research/researchPlant.js';
import type { DrainRequest } from '#lib/game/simulation/economy/factorySpawn.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function addPlant(state: WarfrontState, id = `s_plant_${state.nextEntityId++}`): StructureState {
    const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
    const plant: StructureState = {
        id,
        owner: 0,
        type: 'researchPlant',
        x: hq.x + 80,
        y: hq.y,
        hp: STRUCTURE_TYPES.researchPlant.maxHp,
        buildProgress: 1,
        buildQueue: [],
        production: null,
        autoBuild: [],
        rallyX: null,
        rallyY: null,
        mineId: null,
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false,
        heading: 0,
        blockedCells: [],
        shieldPool: 0,
        shieldQuietTicks: 0
    };
    state.structures[id] = plant;
    return plant;
}

function addTank(state: WarfrontState, hp: number): UnitState {
    const unit: UnitState = {
        id: `u_tank_${state.nextEntityId++}`,
        owner: 0,
        type: 'tank',
        x: 100,
        y: 100,
        heading: 0,
        hp,
        path: null,
        orders: [],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('hasCompletedResearchPlant / countCompletedResearchPlants', () => {
    it('is false with no plants', () => {
        const state = makeTestState(1);
        expect(hasCompletedResearchPlant(state, 0)).toBe(false);
        expect(countCompletedResearchPlants(state, 0)).toBe(0);
    });

    it('ignores incomplete plants', () => {
        const state = makeTestState(1);
        const plant = addPlant(state);
        plant.buildProgress = 0.5;
        expect(hasCompletedResearchPlant(state, 0)).toBe(false);
        expect(countCompletedResearchPlants(state, 0)).toBe(0);
    });

    it('counts completed plants', () => {
        const state = makeTestState(1);
        addPlant(state);
        addPlant(state);
        expect(hasCompletedResearchPlant(state, 0)).toBe(true);
        expect(countCompletedResearchPlants(state, 0)).toBe(2);
    });
});

describe('shouldOpenTechTreeForSelection / shouldHideCommandPanelForResearchPlant', () => {
    it('opens tech tree only for a single completed owned plant', () => {
        const state = makeTestState(1);
        const plant = addPlant(state);
        expect(shouldOpenTechTreeForSelection(state, new Set([plant.id]), 0)).toBe(true);
        expect(shouldOpenTechTreeForSelection(state, new Set([plant.id]), null)).toBe(false);
        expect(shouldOpenTechTreeForSelection(state, new Set([plant.id, 'other']), 0)).toBe(false);

        plant.buildProgress = 0.4;
        expect(shouldOpenTechTreeForSelection(state, new Set([plant.id]), 0)).toBe(false);
    });

    it('hides command panel for completed owned plant with no units', () => {
        const state = makeTestState(1);
        const plant = addPlant(state);
        expect(shouldHideCommandPanelForResearchPlant(plant, 0, 0)).toBe(true);
        expect(shouldHideCommandPanelForResearchPlant(plant, 1, 0)).toBe(false);
        expect(shouldHideCommandPanelForResearchPlant(plant, 0, null)).toBe(false);
        expect(shouldHideCommandPanelForResearchPlant(null, 0, 0)).toBe(false);
    });
});

describe('setResearchActive', () => {
    it('rejects activation without a Research Plant', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        expect(setResearchActive(state, 0, 'landHealth1', true)).toBe(false);
        expect(state.research[0]!.active).toEqual([]);
    });

    it('rejects activation when not playing', () => {
        const state = makeTestState(1);
        addPlant(state);
        expect(setResearchActive(state, 0, 'landHealth1', true)).toBe(false);
        expect(state.research[0]!.active).toEqual([]);
    });

    it('rejects activation when prerequisites are missing', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        addPlant(state);
        expect(setResearchActive(state, 0, 'heavyVehicles', true)).toBe(false);
        expect(state.research[0]!.active).toEqual([]);
    });

    it('activates and deactivates without clearing progress', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        addPlant(state);

        expect(setResearchActive(state, 0, 'landHealth1', true)).toBe(true);
        expect(state.research[0]!.active).toEqual(['landHealth1']);

        state.research[0]!.progress.landHealth1 = 0.4;
        expect(setResearchActive(state, 0, 'landHealth1', false)).toBe(true);
        expect(state.research[0]!.active).toEqual([]);
        expect(state.research[0]!.progress.landHealth1).toBe(0.4);

        expect(setResearchActive(state, 0, 'landHealth1', true)).toBe(true);
        expect(state.research[0]!.active).toEqual(['landHealth1']);
    });

    it('is a no-op when already active', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        addPlant(state);
        setResearchActive(state, 0, 'landHealth1', true);
        expect(setResearchActive(state, 0, 'landHealth1', true)).toBe(false);
        expect(state.research[0]!.active).toEqual(['landHealth1']);
    });
});

describe('queueResearchDrain', () => {
    it('splits capacity equally across active projects', () => {
        const state = makeTestState(1);
        const research = state.research[0]!;
        research.active = ['landHealth1', 'landDamage1', 'visionRange'];
        const requests: DrainRequest[] = [];
        const unlocked = new Set(research.unlocked);

        queueResearchDrain(state, 1, unlocked, research, 1, 0, requests);
        for (const r of requests) r.apply(1);

        expect(research.progress.landHealth1).toBeCloseTo(1 / 75, 5);
        expect(research.progress.landDamage1).toBeCloseTo(1 / 75, 5);
        expect(research.progress.visionRange).toBeCloseTo(1 / 90, 5);
    });

    it('unlocks a project and tops up HP when max HP increases', () => {
        const state = makeTestState(1);
        const research = state.research[0]!;
        research.active = ['landHealth1'];
        research.progress.landHealth1 = 0.99;

        const baseMax = UNIT_TYPES.tank.maxHp;
        const tank = addTank(state, baseMax);
        const requests: DrainRequest[] = [];

        queueResearchDrain(state, STRUCTURE_TYPES.researchPlant.researchRate, new Set(), research, 1, 0, requests);
        expect(requests.length).toBe(1);
        requests[0]!.apply(1);

        expect(research.unlocked).toContain('landHealth1');
        expect(research.active).not.toContain('landHealth1');
        const newMax = effectiveUnitMaxHp('tank', research.unlocked);
        expect(newMax).toBeGreaterThan(baseMax);
        expect(tank.hp).toBe(newMax);
    });

    it('does nothing when capacity is zero', () => {
        const state = makeTestState(1);
        const research = state.research[0]!;
        research.active = ['landHealth1'];
        const requests: DrainRequest[] = [];
        queueResearchDrain(state, 0, new Set(), research, 1, 0, requests);
        expect(requests).toEqual([]);
        expect(research.progress.landHealth1).toBeUndefined();
    });
});

describe('Research Plant capacity vs AI plant count policy', () => {
    it('allows activating more projects than plant count (capacity splits)', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        addPlant(state);
        expect(setResearchActive(state, 0, 'landHealth1', true)).toBe(true);
        expect(setResearchActive(state, 0, 'landDamage1', true)).toBe(true);
        expect(setResearchActive(state, 0, 'improvedExtraction', true)).toBe(true);
        expect(state.research[0]!.active).toHaveLength(3);
        expect(countCompletedResearchPlants(state, 0)).toBe(1);
    });
});
