import { describe, expect, it } from 'vitest';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import {
    noteRoundProgress,
    stalemateHungerScale,
    stalemateLimitTicks,
    ticksSinceProgress
} from './progress';

const players: Player[] = [
    { slotIndex: 0, name: 'A', color: '#f00', isAI: true, difficulty: 'medium' },
    { slotIndex: 1, name: 'B', color: '#0f0', isAI: true, difficulty: 'medium' }
];

describe('round progress / stalemate helpers', () => {
    it('tracks ticks since last progress', () => {
        const state = createInitialState('sn-prog', players, { boardPreset: 'small', totalRounds: 1 });
        expect(state.lastProgressTick).toBe(0);
        state.tick = 40;
        expect(ticksSinceProgress(state)).toBe(40);
        noteRoundProgress(state);
        expect(state.lastProgressTick).toBe(40);
        expect(ticksSinceProgress(state)).toBe(0);
    });

    it('ramps hunger from 25% to 75% of the stalemate window', () => {
        const state = createInitialState('sn-hunger', players, { boardPreset: 'small', totalRounds: 1 });
        const limit = stalemateLimitTicks();
        expect(limit).toBe(
            SNAKE_CONSTANTS.STALEMATE_NO_PROGRESS_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ
        );

        state.tick = Math.floor(limit * 0.25);
        expect(stalemateHungerScale(state)).toBe(0);

        state.tick = Math.floor(limit * 0.5);
        expect(stalemateHungerScale(state)).toBeCloseTo(0.5, 5);

        state.tick = Math.ceil(limit * 0.75);
        expect(stalemateHungerScale(state)).toBe(1);
    });
});
