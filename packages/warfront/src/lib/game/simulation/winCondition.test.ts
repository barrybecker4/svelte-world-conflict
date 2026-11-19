import { describe, expect, it } from 'vitest';
import { checkWinCondition } from '#lib/game/simulation/winCondition.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

describe('checkWinCondition', () => {
    it('ends the match when one player remains in a multiplayer game', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        state.players[1]!.eliminated = true;

        checkWinCondition(state);

        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
        expect(state.winnerTeamId).toBe(0);
    });

    it('ends when one team remains even if multiple teammates are alive', () => {
        const state = makeTestState(4);
        state.phase = 'playing';
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        state.players[2]!.teamId = 1;
        state.players[3]!.teamId = 1;
        state.players[2]!.eliminated = true;
        state.players[3]!.eliminated = true;

        checkWinCondition(state);

        expect(state.phase).toBe('finished');
        expect(state.winnerTeamId).toBe(0);
        expect([0, 1]).toContain(state.winnerId);
    });

    it('does not end while two teams still have alive players', () => {
        const state = makeTestState(4);
        state.phase = 'playing';
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        state.players[2]!.teamId = 1;
        state.players[3]!.teamId = 1;
        state.players[1]!.eliminated = true;
        state.players[3]!.eliminated = true;

        checkWinCondition(state);

        expect(state.phase).toBe('playing');
        expect(state.winnerTeamId).toBeUndefined();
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
        state.winnerTeamId = 1;
        state.players[0]!.eliminated = true;

        checkWinCondition(state);

        expect(state.winnerId).toBe(1);
        expect(state.winnerTeamId).toBe(1);
    });

    it('finishes as a draw when every player is eliminated', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        state.players[0]!.eliminated = true;
        state.players[1]!.eliminated = true;

        checkWinCondition(state);

        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBeUndefined();
        expect(state.winnerTeamId).toBeUndefined();
        expect(state.players.every(p => p.finishPlace === undefined)).toBe(true);
    });
});

