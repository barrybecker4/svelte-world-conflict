import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state.js';
import { isStaleWireUpdate, resignedBarricade, splitWireBarricadeUpdate } from './wireUpdate';

describe('wireUpdate', () => {
    it('detects stale lastUpdateAt', () => {
        expect(isStaleWireUpdate(100, 200)).toBe(true);
        expect(isStaleWireUpdate(200, 200)).toBe(false);
        expect(isStaleWireUpdate(300, 200)).toBe(false);
        expect(isStaleWireUpdate(undefined, 200)).toBe(false);
    });

    it('splits wire payload from barricade fields', () => {
        const state = createInitialState();
        const split = splitWireBarricadeUpdate({
            ...state,
            status: 'ACTIVE',
            turnEndsAt: 123,
            lastUpdateAt: 456
        });
        expect(split.state.pawns).toEqual(state.pawns);
        expect(split.status).toBe('ACTIVE');
        expect(split.turnEndsAt).toBe(123);
        expect(split.lastUpdateAt).toBe(456);
    });

    it('builds resigned barricade state', () => {
        const state = createInitialState();
        const next = resignedBarricade(state, 0);
        expect(next.winner).toBe(1);
        expect(next.phase).toBe('done');
    });
});
