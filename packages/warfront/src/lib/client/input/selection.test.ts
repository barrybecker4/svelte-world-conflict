import { describe, expect, it } from 'vitest';
import {
    nextIdleEngineerId,
    nextIdleId,
    pickAllMobileUnits,
    pickAt,
    pickInRect,
    pickSameTypeInView
} from '#lib/client/input/selection/index.js';
import { STRUCTURE_TYPES, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { makeStructureState } from '#lib/game/actions/makeStructureState.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';

function firstUnit(state: WarfrontState, owner: number): UnitState {
    return Object.values(state.units).find(u => u.owner === owner)!;
}

function firstStructure(state: WarfrontState, owner: number) {
    return Object.values(state.structures).find(s => s.owner === owner)!;
}

function addTestStructure(
    state: WarfrontState,
    owner: number,
    type: StructureTypeId,
    x: number,
    y: number
): StructureState {
    const structure = makeStructureState({
        id: `s_${type}_${state.nextEntityId++}`,
        owner,
        type,
        x,
        y,
        hp: STRUCTURE_TYPES[type].maxHp,
        buildProgress: 1
    });
    state.structures[structure.id] = structure;
    return structure;
}

function emptyVision(cols: number, rows: number): VisionGrid {
    return { cols, rows, visible: new Uint8Array(cols * rows) };
}

describe('nextIdleId', () => {
    it('returns null when the idle list is empty', () => {
        expect(nextIdleId([], 'a')).toBeNull();
    });

    it('returns the first id without a cursor', () => {
        expect(nextIdleId(['a', 'b'], null)).toBe('a');
    });

    it('advances and wraps after the cursor', () => {
        expect(nextIdleId(['a', 'b', 'c'], 'a')).toBe('b');
        expect(nextIdleId(['a', 'b', 'c'], 'c')).toBe('a');
    });

    it('advances past a cursor that is no longer idle instead of restarting', () => {
        expect(nextIdleId(['a', 'c', 'd'], 'b')).toBe('c');
        expect(nextIdleId(['a', 'c'], 'z')).toBe('a');
    });
});

describe('pickAt', () => {
    it('prefers own unit over enemy at the same point', () => {
        const state = makeTestState(2);
        const own = firstUnit(state, 0);
        const enemy = firstUnit(state, 1);
        own.x = 100;
        own.y = 100;
        enemy.x = 100;
        enemy.y = 100;

        const picked = pickAt(state, 100, 100, 0, null);
        expect(picked?.id).toBe(own.id);
        expect(picked?.kind).toBe('unit');
    });

    it('prefers own unit over own structure nearby', () => {
        const state = makeTestState(1);
        const unit = firstUnit(state, 0);
        const hq = firstStructure(state, 0);
        unit.x = hq.x;
        unit.y = hq.y;

        const picked = pickAt(state, hq.x, hq.y, 0, null);
        expect(picked?.id).toBe(unit.id);
        expect(picked?.kind).toBe('unit');
    });

    it('keeps a selected engineer when clicking beside it on its finished structure', () => {
        const state = makeTestState(1);
        const engineer = Object.values(state.units).find(u => u.owner === 0 && u.type === 'engineer')!;
        const built = addTestStructure(state, 0, 'factory', 900, 700);
        engineer.x = built.x + STRUCTURE_TYPES.factory.radius;
        engineer.y = built.y;
        const clickY = engineer.y + 18;

        expect(pickAt(state, engineer.x, clickY, 0, null)?.id).toBe(built.id);
        const picked = pickAt(state, engineer.x, clickY, 0, null, new Set([engineer.id]));
        expect(picked?.id).toBe(engineer.id);
    });

    it('still selects a small structure when clicking its center with an engineer beside it', () => {
        const state = makeTestState(1);
        const engineer = Object.values(state.units).find(u => u.owner === 0 && u.type === 'engineer')!;
        const built = addTestStructure(state, 0, 'tower', 900, 700);
        engineer.x = built.x + STRUCTURE_TYPES.tower.radius + 4;
        engineer.y = built.y;

        const picked = pickAt(state, built.x, built.y, 0, null, new Set([engineer.id]));
        expect(picked?.id).toBe(built.id);
    });

    it('skips fogged enemies when fog and vision are active', () => {
        const state = makeTestState(2);
        state.gameplaySettings.fogOfWar = true;
        const enemy = firstUnit(state, 1);
        enemy.x = 50;
        enemy.y = 50;
        const vision = emptyVision(state.arena.cols, state.arena.rows);

        expect(pickAt(state, 50, 50, 0, vision)).toBeNull();
    });

    it('skips enemy queued blueprints but still picks in-progress ones', () => {
        const state = makeTestState(2);
        for (const id of Object.keys(state.units)) delete state.units[id];

        const queued: StructureState = {
            id: 's_queued',
            owner: 1,
            type: 'powerPlant',
            x: 200,
            y: 200,
            hp: 100,
            buildProgress: 0,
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
        state.structures[queued.id] = queued;
        expect(pickAt(state, 200, 200, 0, null)).toBeNull();

        queued.buildProgress = 0.3;
        expect(pickAt(state, 200, 200, 0, null)?.id).toBe(queued.id);
    });
});

describe('pickInRect', () => {
    it('returns own units inside the rect', () => {
        const state = makeTestState(2);
        const own = firstUnit(state, 0);
        own.x = 200;
        own.y = 200;
        const ids = pickInRect(state, 150, 150, 250, 250, 0);
        expect(ids).toContain(own.id);
    });

    it('prefers combat units over engineers in a mixed box', () => {
        const state = makeTestState(1);
        const units = Object.values(state.units).filter(u => u.owner === 0);
        const engineer = units.find(u => u.type === 'engineer')!;
        const tank = { ...engineer, id: 'u_tank_test', type: 'tank' as const };
        state.units[tank.id] = tank;
        for (const u of [engineer, tank]) {
            u.x = 200;
            u.y = 200;
        }
        expect(pickInRect(state, 150, 150, 250, 250, 0)).toEqual([tank.id]);
    });

    it('selects engineers when the box holds no combat units', () => {
        const state = makeTestState(1);
        const engineer = Object.values(state.units).find(u => u.owner === 0 && u.type === 'engineer')!;
        engineer.x = 200;
        engineer.y = 200;
        expect(pickInRect(state, 150, 150, 250, 250, 0)).toContain(engineer.id);
    });

    it('falls back to a single own structure when no units match', () => {
        const state = makeTestState(1);
        const hq = firstStructure(state, 0);
        // Move all units far away
        for (const u of Object.values(state.units)) {
            if (u.owner === 0) {
                u.x = 10_000;
                u.y = 10_000;
            }
        }
        const ids = pickInRect(state, hq.x - 20, hq.y - 20, hq.x + 20, hq.y + 20, 0);
        expect(ids).toEqual([hq.id]);
    });

    it('returns empty when localSlot is null', () => {
        const state = makeTestState(1);
        expect(pickInRect(state, 0, 0, 1000, 1000, null)).toEqual([]);
    });
});

describe('pickSameTypeInView', () => {
    it('returns all own units of the same type inside the viewport', () => {
        const state = makeTestState(1);
        const engineers = Object.values(state.units).filter(u => u.owner === 0);
        engineers[0]!.x = 100;
        engineers[0]!.y = 100;
        engineers[1]!.x = 150;
        engineers[1]!.y = 100;
        engineers[2]!.x = 900;
        engineers[2]!.y = 900;

        const ids = pickSameTypeInView(state, engineers[0]!.id, 0, 0, 0, 200, 200);
        expect(ids).toContain(engineers[0]!.id);
        expect(ids).toContain(engineers[1]!.id);
        expect(ids).not.toContain(engineers[2]!.id);
    });

    it('returns all own structures of the same type inside the viewport', () => {
        const state = makeTestState(1);
        const hq = firstStructure(state, 0);
        const nearA = addTestStructure(state, 0, 'tower', hq.x + 80, hq.y);
        const nearB = addTestStructure(state, 0, 'tower', hq.x + 120, hq.y);
        const far = addTestStructure(state, 0, 'tower', hq.x + 900, hq.y + 900);
        const arty = addTestStructure(state, 0, 'artillery', hq.x + 100, hq.y);

        const ids = pickSameTypeInView(
            state,
            nearA.id,
            0,
            hq.x,
            hq.y - 50,
            hq.x + 200,
            hq.y + 50
        );
        expect(ids).toContain(nearA.id);
        expect(ids).toContain(nearB.id);
        expect(ids).not.toContain(far.id);
        expect(ids).not.toContain(arty.id);
        expect(ids).not.toContain(hq.id);
    });
});

describe('pickAllMobileUnits', () => {
    it('returns own battle units and excludes engineers and enemies', () => {
        const state = makeTestState(2);
        const hq = firstStructure(state, 0);
        const tank: UnitState = {
            id: 'tank_0',
            owner: 0,
            type: 'tank',
            x: hq.x + 40,
            y: hq.y,
            heading: 0,
            hp: 100,
            path: null,
            orders: [],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0
        };
        const enemyTank: UnitState = {
            ...tank,
            id: 'tank_enemy',
            owner: 1,
            x: hq.x + 80
        };
        state.units[tank.id] = tank;
        state.units[enemyTank.id] = enemyTank;

        const ids = pickAllMobileUnits(state, 0);
        expect(ids).toEqual([tank.id]);
        expect(ids.every(id => state.units[id]!.type !== 'engineer')).toBe(true);
    });

    it('returns empty when localSlot is null', () => {
        expect(pickAllMobileUnits(makeTestState(1), null)).toEqual([]);
    });

    it('returns empty when the player only has engineers', () => {
        expect(pickAllMobileUnits(makeTestState(1), 0)).toEqual([]);
    });
});

describe('nextIdleEngineerId', () => {
    it('cycles idle engineers by id', () => {
        const state = makeTestState(1);
        const hq = firstStructure(state, 0);
        // Clear default units and add two idle engineers with known ids
        state.units = {};
        const a: UnitState = {
            id: 'eng_a',
            owner: 0,
            type: 'engineer',
            x: hq.x,
            y: hq.y,
            heading: 0,
            hp: 100,
            path: null,
            orders: [],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0
        };
        const b: UnitState = { ...a, id: 'eng_b', x: hq.x + 40 };
        state.units[a.id] = a;
        state.units[b.id] = b;

        expect(nextIdleEngineerId(state, 0, null)).toBe('eng_a');
        expect(nextIdleEngineerId(state, 0, 'eng_a')).toBe('eng_b');
        expect(nextIdleEngineerId(state, 0, 'eng_b')).toBe('eng_a');
    });
});
