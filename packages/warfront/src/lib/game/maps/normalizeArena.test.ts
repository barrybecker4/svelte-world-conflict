import { describe, expect, it } from 'vitest';
import { normalizeAutoBuild, normalizeWarfrontState } from '#lib/game/maps/normalizeArena.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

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

describe('normalizeWarfrontState research', () => {
    it('ensures research.active exists and strips legacy plant assignments', () => {
        const state = makeTestState(1);
        const research = state.research[0]!;
        delete (research as { active?: unknown }).active;
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        (hq as { researchProjectId?: string | null }).researchProjectId = 'landHealth1';

        normalizeWarfrontState(state);

        expect(research.active).toEqual([]);
        expect('researchProjectId' in hq).toBe(false);
    });
});
