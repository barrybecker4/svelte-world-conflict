import { describe, expect, it } from 'vitest';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { isSnakeQuiescent } from './quiescence';

const players: Player[] = [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false }];

describe('isSnakeQuiescent', () => {
    it('is false while the match is live', () => {
        const state = createInitialState('sn-q-live', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        expect(isSnakeQuiescent(state)).toBe(false);
        state.phase = 'playing';
        expect(isSnakeQuiescent(state)).toBe(false);
    });

    it('is true only when finished', () => {
        const state = createInitialState('sn-q-done', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        state.phase = 'finished';
        expect(isSnakeQuiescent(state)).toBe(true);
    });
});
