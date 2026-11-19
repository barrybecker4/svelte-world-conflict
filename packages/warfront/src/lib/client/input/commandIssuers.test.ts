import { describe, expect, it } from 'vitest';
import { panDeltaFromKeys, PAN_SPEED } from '#lib/client/input/camera/cameraPan.js';
import {
    buildAttackMoveCommand,
    buildContextCommand,
    buildGroundCommand,
    buildPlaceStructureAction,
    buildRallyActions
} from '#lib/client/input/commands/commandIssuers.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function firstUnit(state: WarfrontState, owner: number): UnitState {
    return Object.values(state.units).find(u => u.owner === owner)!;
}

function firstStructure(state: WarfrontState, owner: number) {
    return Object.values(state.structures).find(s => s.owner === owner)!;
}

function firstEngineer(state: WarfrontState, owner: number): UnitState {
    return Object.values(state.units).find(u => u.owner === owner && u.type === 'engineer')!;
}

function addOwnStructure(
    state: WarfrontState,
    owner: number,
    partial: Partial<StructureState> & Pick<StructureState, 'type' | 'x' | 'y'>
): StructureState {
    const id = `s_test_${state.nextEntityId++}`;
    const structure: StructureState = {
        id,
        owner,
        type: partial.type,
        x: partial.x,
        y: partial.y,
        hp: 500,
        buildProgress: partial.buildProgress ?? 1,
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
    state.structures[id] = structure;
    return structure;
}

describe('panDeltaFromKeys', () => {
    it('pans with arrow keys only', () => {
        const delta = panDeltaFromKeys(new Set(['arrowleft', 'arrowup']), 1, 1);
        expect(delta.dx).toBe(-PAN_SPEED);
        expect(delta.dy).toBe(-PAN_SPEED);
    });

    it('ignores w (not a pan key)', () => {
        const delta = panDeltaFromKeys(new Set(['w']), 1, 1);
        expect(delta).toEqual({ dx: 0, dy: 0 });
    });
});

describe('buildGroundCommand', () => {
    it('returns move for selected units', () => {
        const state = makeTestState(1);
        const unit = firstUnit(state, 0);
        const action = buildGroundCommand(state, new Set([unit.id]), 0, 50, 60, false);
        expect(action).toMatchObject({
            type: 'command',
            order: { kind: 'move', x: 50, y: 60 },
            unitIds: [unit.id]
        });
    });

    it('returns attack-move via buildAttackMoveCommand', () => {
        const state = makeTestState(1);
        const unit = firstUnit(state, 0);
        const action = buildAttackMoveCommand(state, new Set([unit.id]), 0, 50, 60, false);
        expect(action).toMatchObject({
            type: 'command',
            order: { kind: 'attackMove', x: 50, y: 60 },
            unitIds: [unit.id]
        });
    });

    it('returns null when no units selected', () => {
        const state = makeTestState(1);
        const hq = firstStructure(state, 0);
        expect(buildGroundCommand(state, new Set([hq.id]), 0, 0, 0, false)).toBeNull();
    });
});

describe('buildRallyActions', () => {
    it('sets rally for selected owned structures', () => {
        const state = makeTestState(1);
        const hq = firstStructure(state, 0);
        const actions = buildRallyActions(state, new Set([hq.id]), 0, 120, 140);
        expect(actions).toHaveLength(1);
        expect(actions[0]).toMatchObject({
            type: 'setRally',
            structureId: hq.id,
            x: 120,
            y: 140
        });
    });

    it('returns empty when units are also selected', () => {
        const state = makeTestState(1);
        const unit = firstUnit(state, 0);
        const hq = firstStructure(state, 0);
        expect(buildRallyActions(state, new Set([unit.id, hq.id]), 0, 0, 0)).toEqual([]);
    });
});

describe('buildPlaceStructureAction', () => {
    it('fails fast when placement is invalid', () => {
        const state = makeTestState(1);
        const hq = firstStructure(state, 0);
        // Place on top of HQ — invalid
        const action = buildPlaceStructureAction(state, new Set(), 0, 'powerPlant', hq.x, hq.y, false);
        expect(action).toBeNull();
    });

    it('auto-assigns nearest idle engineer when none are selected', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const engineer = firstEngineer(state, 0);
        const mine = state.arena.mines[0]!;

        const action = buildPlaceStructureAction(state, new Set(), 0, 'extractor', mine.x, mine.y, false);
        expect(action).toMatchObject({
            type: 'placeStructure',
            structureType: 'extractor',
            builderIds: [engineer.id]
        });
    });

    it('resumes build when re-placing extractor on an occupied deposit with engineers', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const engineer = firstEngineer(state, 0);
        const mine = state.arena.mines[0]!;
        const blueprint = addOwnStructure(state, 0, {
            type: 'extractor',
            x: mine.x,
            y: mine.y,
            buildProgress: 0
        });
        blueprint.mineId = mine.id;
        mine.extractorId = blueprint.id;

        const action = buildPlaceStructureAction(
            state,
            new Set([engineer.id]),
            0,
            'extractor',
            mine.x + 20,
            mine.y,
            false
        );
        expect(action).toMatchObject({
            type: 'command',
            order: { kind: 'build', targetId: blueprint.id, x: mine.x, y: mine.y },
            unitIds: [engineer.id]
        });
    });
});

describe('buildContextCommand', () => {
    it('attacks an enemy under the cursor', () => {
        const state = makeTestState(2);
        const unit = firstUnit(state, 0);
        const enemy = firstUnit(state, 1);
        enemy.x = 200;
        enemy.y = 200;

        const result = buildContextCommand(state, new Set([unit.id]), 0, 200, 200, false, null);
        expect(result).toMatchObject({
            kind: 'action',
            action: { order: { kind: 'attack', targetId: enemy.id, x: 200, y: 200 } }
        });
    });

    it('orders engineers to build an incomplete own structure', () => {
        const state = makeTestState(1);
        const engineer = firstEngineer(state, 0);
        const blueprint = addOwnStructure(state, 0, {
            type: 'powerPlant',
            x: 300,
            y: 300,
            buildProgress: 0.4
        });

        const result = buildContextCommand(state, new Set([engineer.id]), 0, 300, 300, false, null);
        expect(result).toMatchObject({
            kind: 'action',
            action: {
                order: { kind: 'build', targetId: blueprint.id, x: 300, y: 300 },
                unitIds: [engineer.id]
            }
        });
    });

    it('orders engineers to build an incomplete extractor when clicking the mine rim', () => {
        const state = makeTestState(1);
        const engineer = firstEngineer(state, 0);
        const mine = state.arena.mines[0]!;
        const blueprint = addOwnStructure(state, 0, {
            type: 'extractor',
            x: mine.x,
            y: mine.y,
            buildProgress: 0
        });
        blueprint.mineId = mine.id;
        mine.extractorId = blueprint.id;

        // Click on the crystal rim — outside structure pick radius (16+6) but inside mine snap (72).
        const result = buildContextCommand(
            state,
            new Set([engineer.id]),
            0,
            mine.x + 50,
            mine.y,
            false,
            null
        );
        expect(result).toMatchObject({
            kind: 'action',
            action: {
                order: { kind: 'build', targetId: blueprint.id, x: mine.x, y: mine.y },
                unitIds: [engineer.id]
            }
        });
    });

    it('orders engineers to assist a complete own structure', () => {
        const state = makeTestState(1);
        const engineer = firstEngineer(state, 0);
        const plant = addOwnStructure(state, 0, {
            type: 'powerPlant',
            x: 300,
            y: 300,
            buildProgress: 1
        });

        const result = buildContextCommand(state, new Set([engineer.id]), 0, 300, 300, false, null);
        expect(result).toMatchObject({
            kind: 'action',
            action: {
                order: { kind: 'assist', targetId: plant.id, x: 300, y: 300 },
                unitIds: [engineer.id]
            }
        });
    });

    it('builds a blueprint even when an engineer is parked on top of it', () => {
        const state = makeTestState(1);
        const engineer = firstEngineer(state, 0);
        const blueprint = addOwnStructure(state, 0, {
            type: 'powerPlant',
            x: 300,
            y: 300,
            buildProgress: 0.2
        });
        // Builder sits exactly on the blueprint, so pickAt would otherwise return the unit.
        engineer.x = 300;
        engineer.y = 300;

        const result = buildContextCommand(state, new Set([engineer.id]), 0, 300, 300, false, null);
        expect(result).toMatchObject({
            kind: 'action',
            action: {
                order: { kind: 'build', targetId: blueprint.id, x: 300, y: 300 },
                unitIds: [engineer.id]
            }
        });
    });

    it('orders engineers to assist (repair) an own unit', () => {
        const state = makeTestState(1);
        const engineer = firstEngineer(state, 0);
        const tank: UnitState = {
            id: `u_tank_${state.nextEntityId++}`,
            owner: 0,
            type: 'tank',
            x: 320,
            y: 320,
            hp: 20,
            heading: 0,
            path: null,
            orders: [],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0,
            holdFire: false
        };
        state.units[tank.id] = tank;

        const result = buildContextCommand(state, new Set([engineer.id]), 0, 320, 320, false, null);
        expect(result).toMatchObject({
            kind: 'action',
            action: {
                order: { kind: 'assist', targetId: tank.id, x: 320, y: 320 },
                unitIds: [engineer.id]
            }
        });
    });

    it('returns rally for structures-only selection', () => {
        const state = makeTestState(1);
        const hq = firstStructure(state, 0);
        expect(buildContextCommand(state, new Set([hq.id]), 0, 10, 10, false, null)).toEqual({
            kind: 'rally'
        });
    });

    it('returns null for empty selection', () => {
        const state = makeTestState(1);
        expect(buildContextCommand(state, new Set(), 0, 10, 10, false, null)).toBeNull();
    });
});
