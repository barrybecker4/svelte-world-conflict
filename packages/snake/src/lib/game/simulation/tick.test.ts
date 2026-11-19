import { describe, expect, it } from 'vitest';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { killSnake } from './collisions';
import { checkRoundEnd } from './rounds';
import { simulateTick } from './tick';

const players: Player[] = [
    { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
    { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
];

describe('simulateTick', () => {
    it('transitions countdown to playing', () => {
        const state = createInitialState('sn-cd', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        state.countdownTicksRemaining = 1;
        simulateTick(state);
        expect(state.phase).toBe('playing');
        expect(state.countdownTicksRemaining).toBe(0);
    });

    it('advances from interstitial when timer elapses', () => {
        const state = createInitialState('sn-int', players, {
            boardPreset: 'small',
            totalRounds: 3
        });
        state.phase = 'playing';
        killSnake(state, state.snakes[0]!, 'self');
        checkRoundEnd(state);
        expect(state.phase).toBe('interstitial');
        state.interstitialTicksRemaining = 1;
        simulateTick(state);
        expect(state.phase).toBe('countdown');
        expect(state.roundNumber).toBe(2);
    });

    it('is a no-op when finished', () => {
        const state = createInitialState('sn-fin', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        state.phase = 'finished';
        const tick = state.tick;
        const headX = state.snakes[0]!.path[0]!.x;
        simulateTick(state);
        expect(state.tick).toBe(tick + 1);
        expect(state.snakes[0]!.path[0]!.x).toBe(headX);
    });

    it('decrements fade ticks while playing', () => {
        const state = createInitialState('sn-fade', players, {
            boardPreset: 'small',
            totalRounds: 1,
            wrapBoard: true
        });
        state.phase = 'playing';
        killSnake(state, state.snakes[0]!, 'self');
        const fade = state.snakes[0]!.fadeTicksRemaining;
        expect(fade).toBe(SNAKE_CONSTANTS.FADE_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ);
        simulateTick(state);
        expect(state.snakes[0]!.fadeTicksRemaining).toBe(fade - 1);
    });
});
