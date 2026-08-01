import { describe, expect, it } from 'vitest';
import {
    compareResultsPlayers,
    formatMatchDuration,
    resultHeadline,
    sortedResultsPlayers
} from '$lib/game/ui/battleResults';
import { makeTestPlayer, makeTestState } from '$lib/game/state/testStateFactory';

describe('battleResults', () => {
    it('builds result overlay headlines', () => {
        expect(resultHeadline(null, false)).toBe('Battle over');
        expect(resultHeadline(0, true)).toBe('Victory');
        expect(resultHeadline(1, false)).toBe('Defeat');
        expect(resultHeadline(0, true, 'idle_timeout')).toBe('Game ended — players were idle');
    });

    it('sorts winner first, then by kills', () => {
        const a = makeTestPlayer(0);
        a.unitsKilled = 5;
        a.eliminated = true;
        const b = makeTestPlayer(1);
        b.unitsKilled = 2;
        const c = makeTestPlayer(2);
        c.unitsKilled = 20;
        c.eliminated = true;

        expect(compareResultsPlayers(b, a, undefined, 1)).toBeLessThan(0);
        expect(compareResultsPlayers(c, a, undefined, 1)).toBeLessThan(0);
        expect(compareResultsPlayers(c, a, undefined, undefined)).toBeLessThan(0);

        const state = makeTestState(3);
        state.winnerId = 1;
        state.winnerTeamId = 1;
        state.players[0]!.unitsKilled = 10;
        state.players[0]!.eliminated = true;
        state.players[1]!.unitsKilled = 3;
        state.players[2]!.unitsKilled = 8;
        state.players[2]!.eliminated = true;

        const sorted = sortedResultsPlayers(state);
        expect(sorted.map(p => p.slotIndex)).toEqual([1, 0, 2]);
    });

    it('sorts entire winning team ahead of losers', () => {
        const state = makeTestState(4);
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        state.players[2]!.teamId = 1;
        state.players[3]!.teamId = 1;
        state.winnerTeamId = 0;
        state.winnerId = 0;
        state.players[0]!.unitsKilled = 1;
        state.players[1]!.unitsKilled = 5;
        state.players[1]!.eliminated = true;
        state.players[2]!.unitsKilled = 20;
        state.players[3]!.unitsKilled = 15;

        const sorted = sortedResultsPlayers(state);
        expect(sorted.slice(0, 2).map(p => p.slotIndex).sort()).toEqual([0, 1]);
    });

    it('formats match duration from ticks', () => {
        expect(formatMatchDuration(0)).toBe('0:00');
        expect(formatMatchDuration(10)).toBe('0:01');
        expect(formatMatchDuration(650)).toBe('1:05');
        expect(formatMatchDuration(36000)).toBe('1:00:00');
        expect(formatMatchDuration(36610)).toBe('1:01:01');
    });
});
