import { describe, expect, it } from 'vitest';
import { makeTestState } from '$lib/game/state/testStateFactory';
import { resolveRallyPoint } from '$lib/game/simulation/factorySpawn';
import { rallyMarkersForSelection } from '$lib/game/ui/rallyPoints';
import type { StructureState } from '$lib/game/entities/gameTypes';

function factory(partial: Partial<StructureState> & Pick<StructureState, 'id'>): StructureState {
    return {
        owner: 0,
        type: 'factory',
        x: 100,
        y: 200,
        hp: 1000,
        buildProgress: 1,
        buildQueue: [],
        production: null,
        autoBuild: null,
        rallyX: null,
        rallyY: null,
        mineId: null,
        researchProjectId: null,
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
}

describe('resolveRallyPoint', () => {
    it('uses explicit rally when set', () => {
        expect(resolveRallyPoint(factory({ id: 'f', rallyX: 50, rallyY: 60 }))).toEqual({ x: 50, y: 60 });
    });

    it('defaults south of the factory when unset', () => {
        const s = factory({ id: 'f', x: 100, y: 200 });
        expect(resolveRallyPoint(s)).toEqual({ x: 100, y: 200 + 26 + 40 });
    });
});

describe('rallyMarkersForSelection', () => {
    it('returns a marker for a selected owned factory', () => {
        const state = makeTestState(2);
        const id = 's-factory';
        state.structures[id] = factory({ id, rallyX: 300, rallyY: 400 });

        expect(rallyMarkersForSelection(state, [id], 0)).toEqual([
            { structureId: id, fromX: 100, fromY: 200, toX: 300, toY: 400 }
        ]);
    });

    it('updates the marker target when rally changes on the same selection', () => {
        const state = makeTestState(2);
        const id = 's-factory';
        state.structures[id] = factory({ id, rallyX: 300, rallyY: 400 });
        const selected = [id];

        expect(rallyMarkersForSelection(state, selected, 0)[0]).toMatchObject({ toX: 300, toY: 400 });

        state.structures[id]!.rallyX = 10;
        state.structures[id]!.rallyY = 20;

        expect(rallyMarkersForSelection(state, selected, 0)[0]).toMatchObject({ toX: 10, toY: 20 });
    });

    it('ignores enemy factories and non-factories', () => {
        const state = makeTestState(2);
        state.structures['enemy'] = factory({ id: 'enemy', owner: 1, rallyX: 1, rallyY: 2 });
        const hqId = Object.keys(state.structures).find(id => state.structures[id]!.type === 'hq')!;

        // HQ is also a factory (engineers); enemy factory must be ignored.
        const markers = rallyMarkersForSelection(state, ['enemy', hqId], 0);
        expect(markers).toHaveLength(1);
        expect(markers[0]!.structureId).toBe(hqId);
    });
});
