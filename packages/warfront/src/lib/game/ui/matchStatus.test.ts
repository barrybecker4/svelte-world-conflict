import { describe, expect, it } from 'vitest';
import { matchStatusLabel } from '$lib/game/ui/matchStatus';
import { makeTestState } from '$lib/game/state/testStateFactory';

describe('matchStatusLabel', () => {
    it('shows countdown when starting', () => {
        const state = makeTestState(2);
        state.phase = 'countdown';
        expect(matchStatusLabel(state, '3')).toBe('Starting in 3');
    });

    it('shows winner or battle over when finished', () => {
        const state = makeTestState(2);
        state.phase = 'finished';
        state.winnerId = 1;
        state.players[1]!.name = 'Nova';
        expect(matchStatusLabel(state, '')).toBe('Nova wins');

        state.winnerId = undefined;
        expect(matchStatusLabel(state, '')).toBe('Battle over');
    });

    it('shows alive commander count while playing', () => {
        const state = makeTestState(3);
        state.phase = 'playing';
        state.players[2]!.eliminated = true;
        expect(matchStatusLabel(state, '')).toBe('2 commanders standing');

        state.players[1]!.eliminated = true;
        expect(matchStatusLabel(state, '')).toBe('1 commander standing');
    });
});
