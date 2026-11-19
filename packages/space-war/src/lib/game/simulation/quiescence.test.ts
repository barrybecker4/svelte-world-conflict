import { describe, expect, it } from 'vitest';
import { isSpaceWarQuiescent } from '#lib/game/simulation/quiescence.js';
import { createInitialState } from '#lib/game/state/SpaceWarStateFactory.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

function players(): Player[] {
    return [
        { slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 0, deaths: 0 },
        { slotIndex: 1, name: 'B', color: '#0f0', isAI: true, kills: 0, deaths: 0 }
    ];
}

describe('isSpaceWarQuiescent', () => {
    it('starts in playing phase so battle begins immediately', () => {
        const state = createInitialState('sw-q', players());
        expect(state.phase).toBe('playing');
        expect(state.countdownTicksRemaining).toBe(0);
        expect(isSpaceWarQuiescent(state)).toBe(false);
    });

    it('is not quiescent during playing while match time remains', () => {
        const state = createInitialState('sw-q', players());
        state.phase = 'playing';
        state.countdownTicksRemaining = 0;
        expect(isSpaceWarQuiescent(state)).toBe(false);
    });

    it('is quiescent when match is finished', () => {
        const state = createInitialState('sw-q', players());
        state.phase = 'finished';
        expect(isSpaceWarQuiescent(state)).toBe(true);
    });
});
