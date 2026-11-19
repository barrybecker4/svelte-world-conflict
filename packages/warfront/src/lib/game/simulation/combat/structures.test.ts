import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { buildSpatialHash } from '#lib/game/simulation/spatialHash.js';
import { stepStructureCombat } from '#lib/game/simulation/combat/structures.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function addTower(state: WarfrontState, owner: number, x: number, y: number): StructureState {
    return addStructure(state, owner, 'tower', x, y);
}

function addStructure(
    state: WarfrontState,
    owner: number,
    type: StructureState['type'],
    x: number,
    y: number
): StructureState {
    const structure: StructureState = {
        id: `s_${type}_${state.nextEntityId++}`,
        owner,
        type,
        x,
        y,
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

function addEnemyScout(state: WarfrontState, owner: number, x: number, y: number): UnitState {
    const unit: UnitState = {
        id: `u_scout_${state.nextEntityId++}`,
        owner,
        type: 'scout',
        x,
        y,
        heading: 0,
        hp: UNIT_TYPES.scout.maxHp,
        path: null,
        orders: [],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('stepStructureCombat', () => {
    it('aims the turret heading at the current target', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const tower = addTower(state, 0, hq.x + 80, hq.y);
        const enemy = addEnemyScout(state, 1, tower.x + 60, tower.y + 40);

        const hash = buildSpatialHash(state);
        stepStructureCombat(state, tower, hash, 0.1);

        expect(tower.targetId).toBe(enemy.id);
        expect(tower.heading).toBeCloseTo(Math.atan2(enemy.y - tower.y, enemy.x - tower.x), 5);
    });

    it('does not acquire or fire when holdFire is set', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const arty = addStructure(state, 0, 'artillery', hq.x + 80, hq.y);
        const enemy = addEnemyScout(state, 1, arty.x + 100, arty.y);
        arty.holdFire = true;
        arty.targetId = enemy.id;

        const hash = buildSpatialHash(state);
        const projectilesBefore = Object.keys(state.projectiles).length;
        stepStructureCombat(state, arty, hash, 0.1);

        expect(arty.targetId).toBeNull();
        expect(Object.keys(state.projectiles).length).toBe(projectilesBefore);
    });

    it('heavy tower fires twin tracers from both barrels', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const tower = addStructure(state, 0, 'heavyTower', hq.x + 80, hq.y);
        addEnemyScout(state, 1, tower.x + 80, tower.y);

        const hash = buildSpatialHash(state);
        const tracersBefore = state.tracers.length;
        stepStructureCombat(state, tower, hash, 0.1);

        expect(state.tracers.length - tracersBefore).toBe(2);
        const [a, b] = state.tracers.slice(-2);
        expect(a!.fromY).not.toBeCloseTo(b!.fromY, 1);
    });
});
