import { describe, expect, it } from 'vitest';
import { getStateRng, persistRngState, type RngFields } from './stateRng';

describe('stateRng', () => {
    it('persists and restores the same stream', () => {
        const state: RngFields = { gameId: 'g1', rngSeed: 'seed-a' };
        const rng = getStateRng(state, { missingSeed: 'throw' });
        const first = rng.next();
        persistRngState(state, rng);
        expect(state.rngState).toBeDefined();

        const restored = getStateRng(state, { missingSeed: 'throw' });
        expect(restored.next()).toBe(rng.next());
        expect(first).toBeGreaterThanOrEqual(0);
    });

    it('throws when seed is missing and policy is throw', () => {
        const state: RngFields = { gameId: 'missing' };
        expect(() => getStateRng(state, { missingSeed: 'throw' })).toThrow(/missing rngSeed/);
    });

    it('synthesizes a prefixed seed when missing', () => {
        const state: RngFields = { gameId: 'abc' };
        const rng = getStateRng(state, { missingSeed: { prefix: 'tb-' } });
        expect(state.rngSeed).toBe('tb-abc');
        expect(state.rngState).toBeDefined();
        expect(rng.next()).toBeGreaterThanOrEqual(0);
    });
});
