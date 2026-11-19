import { describe, expect, it } from 'vitest';
import { cloneGameState } from './WarfrontSyncClient';
import { makeTestState } from '#lib/game/state/testStateFactory.js';
import { normalizeWarfrontState } from '#lib/game/maps/normalizeArena.js';

describe('cloneGameState', () => {
    it('copies runtime grids instead of sharing or re-decoding', () => {
        const state = normalizeWarfrontState(makeTestState(2, { arenaId: 'dustbowl' }));
        const srcWalkable = state.arena.walkableGrid!;
        const srcWater = state.arena.waterGrid!;

        const cloned = cloneGameState(state);

        expect(cloned.arena.walkableGrid).toBeInstanceOf(Uint8Array);
        expect(cloned.arena.waterGrid).toBeInstanceOf(Uint8Array);
        expect(cloned.arena.walkableGrid).not.toBe(srcWalkable);
        expect(cloned.arena.waterGrid).not.toBe(srcWater);
        expect(cloned.arena.walkableGrid).toEqual(srcWalkable);
        expect(cloned.arena.waterGrid).toEqual(srcWater);
    });

    it('shares immutable packed terrain strings but clones mines', () => {
        const state = normalizeWarfrontState(makeTestState(2, { arenaId: 'dustbowl' }));
        const cloned = cloneGameState(state);

        expect(cloned.arena.walkable).toBe(state.arena.walkable);
        expect(cloned.arena.water).toBe(state.arena.water);
        expect(cloned.arena.mines).not.toBe(state.arena.mines);
        expect(cloned.arena.mines[0]).not.toBe(state.arena.mines[0]);
        expect(cloned.arena.mines).toEqual(state.arena.mines);

        cloned.arena.mines[0]!.extractorId = 's_clone_only';
        expect(state.arena.mines[0]!.extractorId).toBeNull();
    });

    it('does not mutate the source when the clone grid is edited', () => {
        const state = normalizeWarfrontState(makeTestState(2, { arenaId: 'dustbowl' }));
        const before = state.arena.walkableGrid![0]!;
        const cloned = cloneGameState(state);
        cloned.arena.walkableGrid![0] = before === 0 ? 1 : 0;
        expect(state.arena.walkableGrid![0]).toBe(before);
    });
});
