import { describe, expect, it } from 'vitest';
import {
    compareResultsPlayers,
    formatMatchDuration,
    ordinal,
    resultHeadline,
    sortedResultsPlayers
} from '#lib/game/ui/battleResults.js';
import { makeTestPlayer, makeTestState } from '#lib/game/state/testStateFactory.js';

describe('battleResults', () => {
    it('builds result overlay headlines', () => {
        expect(resultHeadline(null, false)).toBe('Battle over');
        expect(resultHeadline(0, true)).toBe('Victory');
        expect(resultHeadline(1, false)).toBe('Defeat');
        expect(resultHeadline(0, true, 'idle_timeout')).toBe('Game ended — players were idle');
        expect(resultHeadline(1, false, undefined, { matchMode: 'ffa', finishPlace: 4 })).toBe('4th place');
        expect(resultHeadline(1, false, undefined, { matchMode: 'teams', finishPlace: 4 })).toBe('Defeat');
        expect(resultHeadline(0, true, undefined, { matchMode: 'ffa', finishPlace: 1 })).toBe('Victory');
        expect(resultHeadline(1, false, 'idle_timeout', { matchMode: 'ffa', finishPlace: 4 })).toBe(
            'Game ended — players were idle'
        );
    });

    it('formats finish-place ordinals', () => {
        expect(ordinal(1)).toBe('1st');
        expect(ordinal(2)).toBe('2nd');
        expect(ordinal(3)).toBe('3rd');
        expect(ordinal(11)).toBe('11th');
        expect(ordinal(12)).toBe('12th');
        expect(ordinal(13)).toBe('13th');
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
        state.gameplaySettings.matchMode = 'teams';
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
        state.gameplaySettings.matchMode = 'teams';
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

    it('sorts a free-for-all by finish place', () => {
        const state = makeTestState(3);
        state.players[0]!.finishPlace = 2;
        state.players[0]!.unitsKilled = 1;
        state.players[1]!.finishPlace = 1;
        state.players[1]!.unitsKilled = 0;
        state.players[2]!.finishPlace = 3;
        state.players[2]!.unitsKilled = 99;

        expect(sortedResultsPlayers(state).map(p => p.slotIndex)).toEqual([1, 0, 2]);
    });

    it('formats match duration from ticks', () => {
        expect(formatMatchDuration(0)).toBe('0:00');
        expect(formatMatchDuration(10)).toBe('0:01');
        expect(formatMatchDuration(650)).toBe('1:05');
        expect(formatMatchDuration(36000)).toBe('1:00:00');
        expect(formatMatchDuration(36610)).toBe('1:01:01');
    });
});
