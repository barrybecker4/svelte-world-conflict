import { describe, expect, it } from 'vitest';
import { normalizeAutoBuild, normalizeWarfrontState } from '$lib/game/maps/normalizeArena';
import { makeTestState } from '$lib/game/state/testStateFactory';

describe('normalizeAutoBuild', () => {
    it('migrates null and single-type legacy values', () => {
        expect(normalizeAutoBuild(null)).toEqual([]);
        expect(normalizeAutoBuild('scout')).toEqual(['scout']);
        expect(normalizeAutoBuild(['tank', 'scout'])).toEqual(['tank', 'scout']);
    });
});

describe('normalizeWarfrontState autoBuild', () => {
    it('rewrites legacy null autoBuild on structures', () => {
        const state = makeTestState(1);
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        // Simulate pre-list persisted state.
        (hq as { autoBuild: unknown }).autoBuild = null;

        normalizeWarfrontState(state);

        expect(hq.autoBuild).toEqual([]);
    });
});
