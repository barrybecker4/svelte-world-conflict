import { describe, expect, it } from 'vitest';
import { createInitialState } from '$lib/game/state/SnakeStateFactory';
import { reduceSnake } from '$lib/game/actions/reduce';
import { hashSnakeState } from './hashSnakeState';
import { cloneGameState } from '$lib/client/sync/SnakeSyncClient';

describe('hashSnakeState', () => {
    it('is stable for identical states', () => {
        const state = createInitialState('sn-hash', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false }
        ]);
        expect(hashSnakeState(state)).toBe(hashSnakeState(cloneGameState(state)));
    });

    it('changes after a tick', () => {
        const state = createInitialState('sn-hash2', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false }
        ]);
        const before = hashSnakeState(state);
        reduceSnake(state, { type: 'tickFrame' });
        expect(hashSnakeState(state)).not.toBe(before);
    });
});
