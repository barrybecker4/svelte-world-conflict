import { describe, expect, it } from 'vitest';
import { getAiConfig } from '#lib/game/ai/aiDifficultyConfig.js';
import { findAttackTarget, findDefenseThreat, manageArmy } from '#lib/game/ai/aiArmy.js';
import { manageEconomy } from '#lib/game/ai/aiEconomy.js';
import { manageProduction, pickUnitType } from '#lib/game/ai/aiProduction.js';
import { manageResearch } from '#lib/game/ai/aiResearch.js';
import { buildView } from '#lib/game/ai/aiView.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { makeTestPlayer, makeTestState } from '#lib/game/state/testStateFactory.js';

function addUnit(state: WarfrontState, partial: Partial<UnitState> & Pick<UnitState, 'owner' | 'type'>): UnitState {
    const unit: UnitState = {
        id: `u_test_${state.nextEntityId++}`,
        x: 100,
        y: 100,
        heading: 0,
        hp: 100,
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

function addStructure(
    state: WarfrontState,
    partial: Partial<StructureState> & Pick<StructureState, 'owner' | 'type' | 'x' | 'y'>
): StructureState {
    const structure: StructureState = {
        id: `s_test_${state.nextEntityId++}`,
        hp: STRUCTURE_TYPES[partial.type].maxHp,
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
        shieldQuietTicks: 0,
        ...partial
    };
    state.structures[structure.id] = structure;
    return structure;
}

describe('pickUnitType', () => {
    it('prefers tanks when composition is balanced', () => {
        const state = makeTestState(1, { fogOfWar: false });
        const player = makeTestPlayer(0, true);
        player.difficulty = 'medium';
        addUnit(state, { owner: 0, type: 'tank' });
        addUnit(state, { owner: 0, type: 'tank' });
        addUnit(state, { owner: 0, type: 'mobileArtillery' });
        const view = buildView(state, player, getAiConfig('medium'));
        expect(pickUnitType(state, view, new Set())).toBe('tank');
    });

    it('picks rocket trucks when artillery is low and heavy vehicles unlocked', () => {
        const state = makeTestState(1, { fogOfWar: false });
        const player = makeTestPlayer(0, true);
        for (let i = 0; i < 8; i++) addUnit(state, { owner: 0, type: 'tank' });
        const view = buildView(state, player, getAiConfig('medium'));
        expect(pickUnitType(state, view, new Set(['heavyVehicles']))).toBe('rocketTruck');
    });
});

describe('getAiConfig', () => {
    it('defines weak softer than easy without income cheats', () => {
        const weak = getAiConfig('weak');
        const easy = getAiConfig('easy');

        expect(weak.attackDelaySec).toBe(200);
        expect(weak.attackWaveSize).toBeLessThan(easy.attackWaveSize);
        expect(weak.maxExtractors).toBe(2);
        expect(weak.maxPowerPlants).toBe(1);
        expect(weak.defenderFraction).toBeGreaterThan(easy.defenderFraction);
        expect(easy.maxPowerPlants).toBe(5);
        expect(getAiConfig('hard').maxFactories).toBe(4);
        expect(weak).not.toHaveProperty('incomeMultiplier');
        expect(easy).not.toHaveProperty('incomeMultiplier');
    });
});

describe('findAttackTarget', () => {
    it('targets the enemy HQ when that is the only enemy structure', () => {
        const state = makeTestState(2);
        const player = state.players[0]!;
        player.isAI = true;
        const view = buildView(state, player, getAiConfig('medium'));
        const hq1 = Object.values(state.structures).find(s => s.owner === 1 && s.type === 'hq')!;

        const target = findAttackTarget(state, view);
        expect(target).toEqual({ x: hq1.x, y: hq1.y });
    });
});

describe('findDefenseThreat', () => {
    it('detects hostile units near the HQ and ignores distant ones', () => {
        const state = makeTestState(2);
        const player = state.players[0]!;
        player.isAI = true;
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        addUnit(state, { owner: 1, type: 'tank', x: hq.x + 200, y: hq.y });
        addUnit(state, { owner: 1, type: 'tank', x: hq.x + 2000, y: hq.y });

        const view = buildView(state, player, getAiConfig('easy'));
        expect(findDefenseThreat(state, view)).toEqual({ x: hq.x + 200, y: hq.y });
    });

    it('returns null when no hostiles are near the HQ', () => {
        const state = makeTestState(2);
        const player = state.players[0]!;
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        addUnit(state, { owner: 1, type: 'tank', x: hq.x + 2000, y: hq.y });

        const view = buildView(state, player, getAiConfig('easy'));
        expect(findDefenseThreat(state, view)).toBeNull();
    });
});

describe('manageArmy', () => {
    it('does not launch attack waves before attackDelaySec', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        const player = state.players[0]!;
        player.isAI = true;
        player.difficulty = 'weak';
        const config = getAiConfig('weak');
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const enemyHq = Object.values(state.structures).find(s => s.owner === 1 && s.type === 'hq')!;

        for (let i = 0; i < config.attackWaveSize; i++) {
            addUnit(state, { owner: 0, type: 'tank', x: hq.x + 800, y: hq.y, orders: [] });
        }

        state.tick = Math.floor((config.attackDelaySec - 1) * WARFRONT_CONSTANTS.TICK_RATE_HZ);
        const view = buildView(state, player, config);
        manageArmy(state, view);

        for (const unit of view.idleCombatUnits) {
            const order = state.units[unit.id]!.orders[0];
            expect(order?.kind).toBe('attackMove');
            expect(order?.x).toBe(hq.x);
            expect(order?.y).toBe(hq.y);
            expect(order?.x).not.toBe(enemyHq.x);
        }
    });

    it('launches attack waves after attackDelaySec when wave size is met', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        const player = state.players[0]!;
        player.isAI = true;
        player.difficulty = 'weak';
        const config = getAiConfig('weak');
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const enemyHq = Object.values(state.structures).find(s => s.owner === 1 && s.type === 'hq')!;

        for (let i = 0; i < config.attackWaveSize; i++) {
            addUnit(state, { owner: 0, type: 'tank', x: hq.x + 100, y: hq.y, orders: [] });
        }

        state.tick = Math.floor(config.attackDelaySec * WARFRONT_CONSTANTS.TICK_RATE_HZ);
        const view = buildView(state, player, config);
        manageArmy(state, view);

        const attackers = Object.values(state.units).filter(
            u => u.owner === 0 && u.type === 'tank' && u.orders[0]?.kind === 'attackMove'
        );
        expect(attackers.length).toBeGreaterThan(0);
        expect(attackers.some(u => u.orders[0]?.x === enemyHq.x && u.orders[0]?.y === enemyHq.y)).toBe(true);
    });

    it('sends idle combat units to defend when the base is under attack', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        const player = state.players[0]!;
        player.isAI = true;
        player.difficulty = 'easy';
        const config = getAiConfig('easy');
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const enemyHq = Object.values(state.structures).find(s => s.owner === 1 && s.type === 'hq')!;

        const raider = addUnit(state, { owner: 1, type: 'tank', x: hq.x + 150, y: hq.y });
        for (let i = 0; i < 6; i++) {
            addUnit(state, { owner: 0, type: 'tank', x: hq.x - 200, y: hq.y + i * 20, orders: [] });
        }

        state.tick = Math.floor((config.attackDelaySec - 1) * WARFRONT_CONSTANTS.TICK_RATE_HZ);
        const view = buildView(state, player, config);
        manageArmy(state, view);

        const defenders = Object.values(state.units).filter(u => u.owner === 0 && u.type === 'tank');
        expect(defenders.length).toBe(6);
        for (const unit of defenders) {
            const order = unit.orders[0];
            expect(order?.kind).toBe('attackMove');
            // Group move spreads destinations around the threat; stay near the raider, not the enemy HQ.
            expect(Math.hypot((order?.x ?? 0) - raider.x, (order?.y ?? 0) - raider.y)).toBeLessThan(80);
            expect(Math.hypot((order?.x ?? 0) - enemyHq.x, (order?.y ?? 0) - enemyHq.y)).toBeGreaterThan(500);
        }
    });
});

describe('manageEconomy', () => {
    it('respects maxPowerPlants for weak AI', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const player = state.players[0]!;
        player.isAI = true;
        player.difficulty = 'weak';
        const config = getAiConfig('weak');
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;

        addStructure(state, { owner: 0, type: 'extractor', x: hq.x + 80, y: hq.y });
        addStructure(state, { owner: 0, type: 'extractor', x: hq.x + 160, y: hq.y });
        addStructure(state, { owner: 0, type: 'powerPlant', x: hq.x, y: hq.y + 120 });
        addStructure(state, { owner: 0, type: 'factory', x: hq.x - 120, y: hq.y });
        addUnit(state, { owner: 0, type: 'engineer', x: hq.x + 40, y: hq.y + 40, orders: [] });

        state.economies[0]!.energy = 0;
        state.economies[0]!.energyIncome = 0;
        state.economies[0]!.energyDrain = 100;

        const before = Object.values(state.structures).filter(s => s.owner === 0 && s.type === 'powerPlant').length;
        const view = buildView(state, player, config);
        manageEconomy(state, view);
        const after = Object.values(state.structures).filter(s => s.owner === 0 && s.type === 'powerPlant').length;
        const engineer = Object.values(state.units).find(u => u.owner === 0 && u.type === 'engineer')!;

        expect(before).toBe(1);
        expect(after).toBe(1);
        const buildTargetType =
            engineer.orders[0]?.kind === 'build' && engineer.orders[0].targetId
                ? state.structures[engineer.orders[0].targetId]?.type
                : null;
        expect(buildTargetType).not.toBe('powerPlant');
    });
});

describe('manageResearch', () => {
    it('skips advancedArtillery until advancedDefense is unlocked', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const player = makeTestPlayer(0, true);
        player.difficulty = 'medium';
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        addStructure(state, {
            owner: 0,
            type: 'researchPlant',
            x: hq.x + 120,
            y: hq.y
        });
        state.research[0]!.unlocked = [
            'improvedExtraction',
            'efficientPower',
            'landHealth1',
            'landDamage1',
            'visionRange',
            'landHealth2',
            'landDamage2',
            'engineerEfficiency',
            'weaponRange',
            'rateOfFire',
            'movementSpeed',
            'heavyVehicles'
        ];

        const view = buildView(state, player, getAiConfig('medium'));
        manageResearch(state, view);

        expect(state.research[0]!.active).toEqual(['advancedDefense']);
    });

    it('assigns advancedArtillery once advancedDefense is unlocked', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const player = makeTestPlayer(0, true);
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        addStructure(state, {
            owner: 0,
            type: 'researchPlant',
            x: hq.x + 120,
            y: hq.y
        });
        state.research[0]!.unlocked = [
            'improvedExtraction',
            'efficientPower',
            'landHealth1',
            'landDamage1',
            'visionRange',
            'landHealth2',
            'landDamage2',
            'engineerEfficiency',
            'weaponRange',
            'rateOfFire',
            'movementSpeed',
            'heavyVehicles',
            'advancedDefense'
        ];

        const view = buildView(state, player, getAiConfig('medium'));
        manageResearch(state, view);

        expect(state.research[0]!.active).toEqual(['advancedArtillery']);
    });
});

describe('manageProduction', () => {
    it('sets Land Factory auto-build through applyReplaceAutoBuild', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        state.gameplaySettings.fogOfWar = false;
        const player = makeTestPlayer(0, true);
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        const factory = addStructure(state, {
            owner: 0,
            type: 'factory',
            x: hq.x + 120,
            y: hq.y
        });
        addUnit(state, { owner: 0, type: 'tank' });
        addUnit(state, { owner: 0, type: 'tank' });
        addUnit(state, { owner: 0, type: 'mobileArtillery' });

        const view = buildView(state, player, getAiConfig('medium'));
        manageProduction(state, view);

        expect(factory.autoBuild).toEqual(['tank']);
    });

    it('does not set auto-build on an incomplete factory', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const player = makeTestPlayer(0, true);
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        const factory = addStructure(state, {
            owner: 0,
            type: 'factory',
            x: hq.x + 120,
            y: hq.y,
            buildProgress: 0.4
        });

        const view = buildView(state, player, getAiConfig('medium'));
        manageProduction(state, view);

        expect(factory.autoBuild).toEqual([]);
    });

    it('queues engineers at HQ via applyQueueUnit when under target', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const player = makeTestPlayer(0, true);
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        expect(Object.values(state.units).filter(u => u.owner === 0 && u.type === 'engineer').length).toBeLessThan(
            4
        );

        const view = buildView(state, player, getAiConfig('medium'));
        manageProduction(state, view);

        expect(hq.buildQueue).toEqual(['engineer']);
    });
});
