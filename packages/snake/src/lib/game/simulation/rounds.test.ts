import { describe, expect, it } from 'vitest';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { killSnake } from './collisions';
import { stalemateLimitTicks } from './progress';
import {
    advanceFromInterstitial,
    checkRoundEnd,
    livingSnakes,
    pickStalemateWinner
} from './rounds';

const twoPlayers: Player[] = [
    { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
    { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
];

const solo: Player[] = [{ slotIndex: 0, name: 'Solo', color: '#f00', isAI: false }];

function playing(gameId: string, players: Player[], totalRounds = 3) {
    const state = createInitialState(gameId, players, {
        boardPreset: 'small',
        totalRounds,
        foodCount: 1
    });
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

describe('rounds', () => {
    it('ends solo round when the only snake dies', () => {
        const state = playing('sn-solo-end', solo, 1);
        killSnake(state, state.snakes[0]!, 'wall');
        checkRoundEnd(state);
        expect(state.phase).toBe('finished');
        expect(state.roundWinnerId).toBeUndefined();
    });

    it('awards round to last living snake and enters interstitial', () => {
        const state = playing('sn-last-alive', twoPlayers, 3);
        killSnake(state, state.snakes[0]!, 'self');
        checkRoundEnd(state);
        expect(state.phase).toBe('interstitial');
        expect(state.roundWinnerId).toBe(1);
        expect(state.roundWins[1]).toBe(1);
    });

    it('finishes match on last round and uses peakLength for win ties', () => {
        const state = playing('sn-match-tie', twoPlayers, 1);
        state.roundWins[0] = 0;
        state.roundWins[1] = 0;
        state.peakLength[0] = 100;
        state.peakLength[1] = 40;
        killSnake(state, state.snakes[0]!, 'self');
        killSnake(state, state.snakes[1]!, 'self');
        checkRoundEnd(state);
        expect(state.phase).toBe('finished');
        // Both dead → draw round (no winner increment); equal wins → peak breaks tie
        expect(state.matchWinnerIds).toEqual([0]);
    });

    it('advanceFromInterstitial starts next countdown round', () => {
        const state = playing('sn-advance', twoPlayers, 3);
        killSnake(state, state.snakes[0]!, 'self');
        checkRoundEnd(state);
        expect(state.phase).toBe('interstitial');

        advanceFromInterstitial(state);
        expect(state.phase).toBe('countdown');
        expect(state.roundNumber).toBe(2);
        expect(livingSnakes(state)).toHaveLength(2);
        expect(state.countdownTicksRemaining).toBe(
            SNAKE_CONSTANTS.COUNTDOWN_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ
        );
    });

    it('pickStalemateWinner prefers longer living snakes then peak then slot', () => {
        const state = playing('sn-stale-pick', twoPlayers, 1);
        state.snakes[0]!.length = 40;
        state.snakes[1]!.length = 80;
        expect(pickStalemateWinner(state)).toBe(1);

        state.snakes[0]!.length = 80;
        state.peakLength[0] = 200;
        state.peakLength[1] = 90;
        expect(pickStalemateWinner(state)).toBe(0);
    });

    it('ends the round on no-progress stalemate and awards the longest snake', () => {
        const state = playing('sn-stale-end', twoPlayers, 3);
        state.snakes[0]!.length = 30;
        state.snakes[1]!.length = 55;
        state.lastProgressTick = 10;
        state.tick = 10 + stalemateLimitTicks() - 1;

        checkRoundEnd(state);
        expect(state.phase).toBe('playing');

        state.tick += 1;
        checkRoundEnd(state);
        expect(state.phase).toBe('interstitial');
        expect(state.roundWinnerId).toBe(1);
        expect(state.roundWins[1]).toBe(1);
    });

    it('does not apply stalemate to solo survival', () => {
        const state = playing('sn-stale-solo', solo, 1);
        state.lastProgressTick = 0;
        state.tick = stalemateLimitTicks() + 100;
        checkRoundEnd(state);
        expect(state.phase).toBe('playing');
    });

    it('resets progress clock when a new round starts', () => {
        const state = playing('sn-stale-reset', twoPlayers, 3);
        state.tick = 500;
        state.lastProgressTick = 10;
        killSnake(state, state.snakes[0]!, 'self');
        checkRoundEnd(state);
        advanceFromInterstitial(state);
        expect(state.lastProgressTick).toBe(state.tick);
    });
});
