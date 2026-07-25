import { describe, expect, it } from 'vitest';
import { createInitialState } from '$lib/game/state/SnakeStateFactory';
import type { Player, SnakeState } from '$lib/game/entities/gameTypes';
import {
    computeStateUpdateEffects,
    formatCountdownText,
    inferDeathCause
} from './snakeSession';

const players: Player[] = [
    { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
    { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
];

function cloneState(state: SnakeState): SnakeState {
    return structuredClone(state);
}

describe('snakeSession effects', () => {
    it('formats countdown seconds and GO', () => {
        expect(formatCountdownText('countdown', 60)).toBe('3');
        expect(formatCountdownText('countdown', 0)).toBe('GO!');
        expect(formatCountdownText('playing', 0)).toBe('');
    });

    it('detects food eaten by removed food ids', () => {
        const prev = createInitialState('sn-fx-food', players, {
            boardPreset: 'small',
            foodCount: 2,
            totalRounds: 1
        });
        const next = cloneState(prev);
        const eatenId = next.foods[0]!.id;
        next.foods = next.foods.filter(f => f.id !== eatenId);
        next.foods.push({ id: 99, x: 10, y: 10, kind: 'apple' });

        const effects = computeStateUpdateEffects(prev, next, new Set());
        expect(effects.foodEaten).toBe(1);
        expect(effects.wallDeaths + effects.bodyDeaths).toBe(0);
    });

    it('classifies wall deaths near arena edge', () => {
        const state = createInitialState('sn-fx-wall', players, {
            boardPreset: 'small',
            wrapBoard: false,
            snakeThickness: 10,
            totalRounds: 1
        });
        state.snakes[0]!.alive = false;
        state.snakes[0]!.path = [{ x: 2, y: 100 }, { x: 20, y: 100 }];
        state.eliminated = [0];

        expect(inferDeathCause(state, 0)).toBe('wall');

        const prev = createInitialState('sn-fx-wall-2', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        const next = cloneState(prev);
        next.snakes[0]!.alive = false;
        next.snakes[0]!.path = [{ x: 1, y: 50 }, { x: 20, y: 50 }];
        next.eliminated = [0];

        const effects = computeStateUpdateEffects(prev, next, new Set());
        expect(effects.wallDeaths).toBe(1);
        expect(effects.bodyDeaths).toBe(0);
    });

    it('classifies mid-arena deaths as body hits', () => {
        const state = createInitialState('sn-fx-body', players, {
            boardPreset: 'small',
            wrapBoard: false,
            snakeThickness: 10,
            totalRounds: 1
        });
        state.snakes[1]!.alive = false;
        state.snakes[1]!.path = [
            { x: state.arenaWidth / 2, y: state.arenaHeight / 2 },
            { x: state.arenaWidth / 2 - 20, y: state.arenaHeight / 2 }
        ];
        expect(inferDeathCause(state, 1)).toBe('body');
    });

    it('detects countdown ticks, go, and round end', () => {
        const prev = createInitialState('sn-fx-phase', players, {
            boardPreset: 'small',
            totalRounds: 2
        });
        prev.phase = 'countdown';
        prev.countdownTicksRemaining = 41; // ceil(41/20) = 3

        const mid = cloneState(prev);
        mid.countdownTicksRemaining = 20; // ceil = 1
        expect(computeStateUpdateEffects(prev, mid, new Set()).countdownTick).toBe(true);

        const playing = cloneState(mid);
        playing.phase = 'playing';
        playing.countdownTicksRemaining = 0;
        expect(computeStateUpdateEffects(mid, playing, new Set()).roundStarted).toBe(true);

        const interstitial = cloneState(playing);
        interstitial.phase = 'interstitial';
        expect(computeStateUpdateEffects(playing, interstitial, new Set()).roundEnded).toBe(true);
    });
});
