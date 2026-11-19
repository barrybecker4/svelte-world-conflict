import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { acquireTarget } from '#lib/game/simulation/combat/combat.js';
import { applyDamageToStructure } from '#lib/game/simulation/combat/damage.js';
import { buildSpatialHash } from '#lib/game/simulation/spatialHash.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function makePlayingState(): WarfrontState {
    const state = makeTestState(2);
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

function hqOf(state: WarfrontState, owner: number) {
    return Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
}

function addBlueprint(
    state: WarfrontState,
    owner: number,
    buildProgress: number,
    x?: number,
    y?: number
): StructureState {
    const hq = hqOf(state, owner);
    const def = STRUCTURE_TYPES.powerPlant;
    const structure: StructureState = {
        id: `s_bp_${state.nextEntityId++}`,
        owner,
        type: 'powerPlant',
        x: x ?? hq.x + 100,
        y: y ?? hq.y,
        hp: Math.max(1, def.maxHp * 0.1),
        buildProgress,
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

function addTank(state: WarfrontState, owner: number, x: number, y: number): UnitState {
    const unit: UnitState = {
        id: `u_tank_${state.nextEntityId++}`,
        owner,
        type: 'tank',
        x,
        y,
        heading: 0,
        hp: UNIT_TYPES.tank.maxHp,
        path: null,
        orders: [],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0
    };
    state.units[unit.id] = unit;
    return unit;
}

/** Keep only the blueprint as an enemy near the tank so acquire isn't confounded by HQ/army. */
function isolateEnemyBlueprint(state: WarfrontState, blueprint: StructureState): UnitState {
    for (const id of Object.keys(state.units)) {
        if (state.units[id]!.owner === 1) delete state.units[id];
    }
    const enemyHq = hqOf(state, 1);
    enemyHq.x = 40;
    enemyHq.y = 40;
    blueprint.x = 700;
    blueprint.y = 700;
    return addTank(state, 0, blueprint.x - 40, blueprint.y);
}

describe('queued blueprint combat', () => {
    it('does not acquire or damage a blueprint that has not begun construction', () => {
        const state = makePlayingState();
        const blueprint = addBlueprint(state, 1, 0);
        const tank = isolateEnemyBlueprint(state, blueprint);
        const hash = buildSpatialHash(state);

        expect(acquireTarget(state, hash, tank.x, tank.y, tank.owner, 120)).toBeNull();

        const hpBefore = blueprint.hp;
        applyDamageToStructure(state, blueprint, 9999, 0);
        expect(state.structures[blueprint.id]).toBeDefined();
        expect(blueprint.hp).toBe(hpBefore);
    });

    it('acquires and destroys a blueprint once construction has begun', () => {
        const state = makePlayingState();
        const blueprint = addBlueprint(state, 1, 0.2);
        const tank = isolateEnemyBlueprint(state, blueprint);
        const hash = buildSpatialHash(state);

        expect(acquireTarget(state, hash, tank.x, tank.y, tank.owner, 120)).toBe(blueprint.id);

        applyDamageToStructure(state, blueprint, 9999, 0);
        expect(state.structures[blueprint.id]).toBeUndefined();
    });
});
