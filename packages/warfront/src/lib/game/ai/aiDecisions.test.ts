import { describe, expect, it } from 'vitest';
import { getAiConfig } from '$lib/game/ai/aiDifficultyConfig';
import { findAttackTarget } from '$lib/game/ai/aiArmy';
import { pickUnitType } from '$lib/game/ai/aiProduction';
import { manageResearch } from '$lib/game/ai/aiResearch';
import { buildView } from '$lib/game/ai/aiView';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { makeTestPlayer, makeTestState } from '$lib/game/state/testStateFactory';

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
