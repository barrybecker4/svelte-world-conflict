import { describe, expect, it } from 'vitest';
import { checkWinCondition } from '$lib/game/simulation/winCondition';
import { makeTestState } from '$lib/game/state/testStateFactory';

describe('checkWinCondition', () => {
    it('ends the match when one player remains in a multiplayer game', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        state.players[1]!.eliminated = true;

        checkWinCondition(state);

        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
    });

    it('does not auto-finish a solo sandbox while the player is alive', () => {
        const state = makeTestState(1);
        state.phase = 'playing';

        checkWinCondition(state);

        expect(state.phase).toBe('playing');
        expect(state.winnerId).toBeUndefined();
    });

    it('is a no-op when the match is already finished', () => {
        const state = makeTestState(2);
        state.phase = 'finished';
        state.winnerId = 1;
        state.players[0]!.eliminated = true;

        checkWinCondition(state);

        expect(state.winnerId).toBe(1);
    });
});
