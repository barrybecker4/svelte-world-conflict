import { describe, expect, it } from 'vitest';
import { matchStatusLabel } from '#lib/game/ui/matchStatus.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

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
        state.winnerTeamId = 1;
        state.players[1]!.name = 'Nova';
        expect(matchStatusLabel(state, '')).toBe('Nova wins');

        state.winnerId = undefined;
        state.winnerTeamId = undefined;
        expect(matchStatusLabel(state, '')).toBe('Battle over');

        state.endReason = 'idle_timeout';
        expect(matchStatusLabel(state, '')).toBe('Ended — idle');
    });

    it('shows team victory when multiple teammates win', () => {
        const state = makeTestState(4);
        state.phase = 'finished';
        state.gameplaySettings.matchMode = 'teams';
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        state.winnerTeamId = 0;
        state.winnerId = 0;
        expect(matchStatusLabel(state, '')).toBe('Team A wins');
    });

    it('shows alive commander count while playing', () => {
        const state = makeTestState(3);
        state.phase = 'playing';
        state.players[2]!.eliminated = true;
        expect(matchStatusLabel(state, '')).toBe('2 commanders standing');

        state.players[1]!.eliminated = true;
        expect(matchStatusLabel(state, '')).toBe('1 commander standing');
    });

    it('shows team count in teams mode', () => {
        const state = makeTestState(4);
        state.phase = 'playing';
        state.gameplaySettings.matchMode = 'teams';
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        state.players[2]!.teamId = 1;
        state.players[3]!.teamId = 1;
        expect(matchStatusLabel(state, '')).toBe('2 teams standing');
    });
});
