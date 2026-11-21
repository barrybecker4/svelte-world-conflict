import { describe, expect, it } from 'vitest';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { runEconomy } from '#lib/game/simulation/economy/economy.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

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
    state.structures[structure.id] = structure;
    return structure;
}

function addEngineer(state: WarfrontState, owner: number, x: number, y: number): UnitState {
    const unit: UnitState = {
        id: `u_test_${state.nextEntityId++}`,
        owner,
        type: 'engineer',
        x,
        y,
        hp: UNIT_TYPES.engineer.maxHp,
        heading: 0,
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

describe('runEconomy', () => {
    it('accrues HQ trickle income', () => {
        const state = makeTestState(1);
        const economy = state.economies[0]!;
        const massBefore = economy.mass;
        const energyBefore = economy.energy;

        runEconomy(state, 1);

        expect(economy.mass).toBeGreaterThan(massBefore);
        expect(economy.energy).toBeGreaterThan(energyBefore);
        expect(economy.massIncome).toBeGreaterThan(0);
        expect(economy.stallFactor).toBe(1);
    });

    it('produces a queued unit from a factory and charges its cost', () => {
        const state = makeTestState(1);
        const factory = addCompletedStructure(state, 0, 'factory');
        factory.buildQueue.push('tank');

        const unitsBefore = Object.keys(state.units).length;
        const player = state.players[0]!;
        const builtBefore = player.unitsBuilt;

        // Tank builds in 10s unstalled; starting stockpile easily covers it.
        for (let i = 0; i < 15; i++) {
            runEconomy(state, 1);
        }

        const units = Object.values(state.units);
        expect(units.length).toBe(unitsBefore + 1);
        expect(units.some(u => u.type === 'tank' && u.owner === 0)).toBe(true);
        expect(player.unitsBuilt).toBe(builtBefore + 1);
        expect(factory.production).toBeNull();
    });

    it('stalls proportionally when drains exceed income and stockpile', () => {
        const state = makeTestState(1);
        const economy = state.economies[0]!;
        economy.mass = 0;
        economy.energy = 0;

        const factory = addCompletedStructure(state, 0, 'factory');
        factory.buildQueue.push('tank');

        runEconomy(state, 1);

        expect(economy.stallFactor).toBeLessThan(1);
        expect(economy.stallFactor).toBeGreaterThan(0);
        // Progress still advances, just slower.
        expect(factory.production).not.toBeNull();
        expect(factory.production!.progress).toBeGreaterThan(0);
        expect(factory.production!.progress).toBeLessThan(1 / 10);
    });

    it('respects the unit cap', () => {
        const state = makeTestState(1, { unitCap: 25 });
        const factory = addCompletedStructure(state, 0, 'factory');
        factory.autoBuild = ['scout'];
        state.economies[0]!.mass = WARFRONT_CONSTANTS.BASE_MASS_STORAGE;
        state.economies[0]!.energy = WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE;

        // Scouts build in 4s; give it plenty of time to hit the cap.
        for (let i = 0; i < 300; i++) {
            runEconomy(state, 1);
            state.economies[0]!.mass = WARFRONT_CONSTANTS.BASE_MASS_STORAGE;
            state.economies[0]!.energy = WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE;
        }

        const owned = Object.values(state.units).filter(u => u.owner === 0);
        expect(owned.length).toBeLessThanOrEqual(25);
        expect(owned.length).toBeGreaterThan(20);
    });

    it('keeps the build queue when unit cap blocks production start', () => {
        const state = makeTestState(1);
        const ownedCount = Object.values(state.units).filter(u => u.owner === 0).length;
        state.gameplaySettings.unitCap = ownedCount;

        const factory = addCompletedStructure(state, 0, 'factory');
        factory.buildQueue = ['scout'];
        state.economies[0]!.mass = WARFRONT_CONSTANTS.BASE_MASS_STORAGE;
        state.economies[0]!.energy = WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE;

        runEconomy(state, 1);

        expect(factory.production).toBeNull();
        expect(factory.buildQueue).toEqual(['scout']);
    });

    it('completes research and unlocks the project', () => {
        const state = makeTestState(1);
        addCompletedStructure(state, 0, 'researchPlant');
        state.research[0]!.active = ['landHealth1'];
        state.economies[0]!.energy = WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE;

        let unlocked = false;
        for (let i = 0; i < 600 && !unlocked; i++) {
            runEconomy(state, 1);
            state.economies[0]!.energy = WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE;
            unlocked = state.research[0]!.unlocked.includes('landHealth1');
        }

        expect(unlocked).toBe(true);
        expect(state.research[0]!.active).not.toContain('landHealth1');
        expect(state.research[0]!.progress.landHealth1).toBeUndefined();
    });

    it('splits one plant capacity equally across three active projects', () => {
        const state = makeTestState(1);
        addCompletedStructure(state, 0, 'researchPlant');
        state.research[0]!.active = ['landHealth1', 'landDamage1', 'visionRange'];
        state.economies[0]!.energy = WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE;

        runEconomy(state, 1);

        // capacity 1 / 3 projects / cost 25 → 1/75
        expect(state.research[0]!.progress.landHealth1).toBeCloseTo(1 / 75, 5);
        expect(state.research[0]!.progress.landDamage1).toBeCloseTo(1 / 75, 5);
        // visionRange cost 30 → 1/90
        expect(state.research[0]!.progress.visionRange).toBeCloseTo(1 / 90, 5);
    });

    it('three plants researching three projects match one plant on one project', () => {
        const state = makeTestState(1);
        addCompletedStructure(state, 0, 'researchPlant');
        addCompletedStructure(state, 0, 'researchPlant');
        addCompletedStructure(state, 0, 'researchPlant');
        state.research[0]!.active = ['landHealth1', 'landDamage1', 'visionRange'];
        state.economies[0]!.energy = WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE;

        runEconomy(state, 1);

        // capacity 3 / 3 = 1 per project → landHealth1 cost 25 → 1/25
        expect(state.research[0]!.progress.landHealth1).toBeCloseTo(1 / 25, 5);
        expect(state.research[0]!.progress.landDamage1).toBeCloseTo(1 / 25, 5);
        expect(state.research[0]!.progress.visionRange).toBeCloseTo(1 / 30, 5);
    });

    it('repairs a damaged complete structure when an engineer assists on-site', () => {
        const state = makeTestState(1);
        const plant = addCompletedStructure(state, 0, 'powerPlant');
        plant.hp = STRUCTURE_TYPES.powerPlant.maxHp * 0.1;
        const hpBefore = plant.hp;

        const eng = addEngineer(state, 0, plant.x + 10, plant.y);
        eng.path = null;
        eng.orders = [{ kind: 'assist', x: plant.x, y: plant.y, targetId: plant.id }];

        state.economies[0]!.mass = WARFRONT_CONSTANTS.BASE_MASS_STORAGE;
        state.economies[0]!.energy = WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE;

        runEconomy(state, 1);

        expect(plant.hp).toBeGreaterThan(hpBefore);
        expect(plant.hp).toBeLessThanOrEqual(STRUCTURE_TYPES.powerPlant.maxHp);
    });

    it('repairs a damaged own unit when an engineer assists on-site', () => {
        const state = makeTestState(1);
        const tank: UnitState = {
            id: `u_tank_${state.nextEntityId++}`,
            owner: 0,
            type: 'tank',
            x: 400,
            y: 400,
            hp: UNIT_TYPES.tank.maxHp * 0.2,
            heading: 0,
            path: null,
            orders: [],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0,
            holdFire: false
        };
        state.units[tank.id] = tank;
        const hpBefore = tank.hp;

        const eng = addEngineer(state, 0, tank.x + 8, tank.y);
        eng.path = null;
        eng.orders = [{ kind: 'assist', x: tank.x, y: tank.y, targetId: tank.id }];

        state.economies[0]!.mass = WARFRONT_CONSTANTS.BASE_MASS_STORAGE;
        state.economies[0]!.energy = WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE;

        runEconomy(state, 1);

        expect(tank.hp).toBeGreaterThan(hpBefore);
        expect(tank.hp).toBeLessThanOrEqual(UNIT_TYPES.tank.maxHp);
    });
});
