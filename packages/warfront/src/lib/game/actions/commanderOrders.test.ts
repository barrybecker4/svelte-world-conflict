import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import {
    applyQueueUnit,
    applyReplaceAutoBuild,
    applySetAutoBuild,
    applySetHoldFire,
    applyStop
} from '#lib/game/actions/commanderOrders.js';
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

function addStructure(
    state: WarfrontState,
    partial: Partial<StructureState> & Pick<StructureState, 'owner' | 'type' | 'x' | 'y'>
): StructureState {
    const structure: StructureState = {
        id: `s_${state.nextEntityId++}`,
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

describe('commanderOrders', () => {
    it('applyStop clears orders and sets holdFire', () => {
        const state = makePlayingState();
        const tank = addUnit(state, { owner: 0, type: 'tank', x: 200, y: 200 });
        tank.orders = [{ kind: 'move', x: 400, y: 400 }];
        tank.path = [{ x: 400, y: 400 }];
        tank.targetId = 'enemy';

        applyStop(state, 0, [tank.id]);

        expect(tank.orders).toEqual([]);
        expect(tank.path).toBeNull();
        expect(tank.targetId).toBeNull();
        expect(tank.holdFire).toBe(true);
    });

    it('applySetHoldFire toggles owned completed stationary artillery only', () => {
        const state = makePlayingState();
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const arty = addStructure(state, {
            owner: 0,
            type: 'artillery',
            x: hq.x + 100,
            y: hq.y
        });
        arty.targetId = 'hostile';
        const incomplete = addStructure(state, {
            owner: 0,
            type: 'artillery',
            x: hq.x + 200,
            y: hq.y,
            buildProgress: 0.5
        });
        const tower = addStructure(state, {
            owner: 0,
            type: 'tower',
            x: hq.x + 300,
            y: hq.y
        });

        applySetHoldFire(state, 0, [arty.id, incomplete.id, tower.id], true);

        expect(arty.holdFire).toBe(true);
        expect(arty.targetId).toBeNull();
        expect(incomplete.holdFire).toBe(false);
        expect(tower.holdFire).toBe(false);
    });

    it('applyQueueUnit rejects when canProduce fails', () => {
        const state = makePlayingState();
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const factory = addStructure(state, {
            owner: 0,
            type: 'factory',
            x: hq.x + 120,
            y: hq.y
        });

        applyQueueUnit(state, 0, factory.id, 'heavyTank');
        expect(factory.buildQueue).toEqual([]);

        applyQueueUnit(state, 0, hq.id, 'tank');
        expect(hq.buildQueue).toEqual([]);

        applyQueueUnit(state, 0, hq.id, 'engineer');
        expect(hq.buildQueue).toEqual(['engineer']);
    });

    it('applySetAutoBuild toggles and rejects locked types', () => {
        const state = makePlayingState();
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const factory = addStructure(state, {
            owner: 0,
            type: 'factory',
            x: hq.x + 120,
            y: hq.y
        });

        applySetAutoBuild(state, 0, factory.id, 'heavyTank');
        expect(factory.autoBuild).toEqual([]);

        applySetAutoBuild(state, 0, factory.id, 'tank');
        expect(factory.autoBuild).toEqual(['tank']);
        applySetAutoBuild(state, 0, factory.id, 'tank');
        expect(factory.autoBuild).toEqual([]);
    });

    it('applyReplaceAutoBuild sets a single type when canProduce allows', () => {
        const state = makePlayingState();
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const factory = addStructure(state, {
            owner: 0,
            type: 'factory',
            x: hq.x + 120,
            y: hq.y,
            autoBuild: ['scout', 'tank']
        });

        applyReplaceAutoBuild(state, 0, factory.id, 'heavyTank');
        expect(factory.autoBuild).toEqual(['scout', 'tank']);

        applyReplaceAutoBuild(state, 0, factory.id, 'mobileArtillery');
        expect(factory.autoBuild).toEqual(['mobileArtillery']);
    });
});
