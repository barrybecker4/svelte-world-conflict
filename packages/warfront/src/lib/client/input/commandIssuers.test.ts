import { describe, expect, it } from 'vitest';
import { panDeltaFromKeys, PAN_SPEED } from '$lib/client/input/cameraPan';
import {
    buildGroundCommand,
    buildPlaceStructureAction,
    buildRallyActions
} from '$lib/client/input/commandIssuers';
import type { UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { makeTestState } from '$lib/game/state/testStateFactory';

function firstUnit(state: WarfrontState, owner: number): UnitState {
    return Object.values(state.units).find(u => u.owner === owner)!;
}

function firstStructure(state: WarfrontState, owner: number) {
    return Object.values(state.structures).find(s => s.owner === owner)!;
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
    it('returns attack-move for selected units', () => {
        const state = makeTestState(1);
        const unit = firstUnit(state, 0);
        const action = buildGroundCommand(state, new Set([unit.id]), 0, 50, 60, false);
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
});
