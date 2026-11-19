import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import type { Player, SnakeState } from '#lib/game/entities/gameTypes.js';
import { computeStateUpdateEffects, formatCountdownText } from './snakeSession';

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
        expect(formatCountdownText('interstitial', 0)).toBe('Next round…');
    });

    it('throws when eliminated without deathInfo', () => {
        const prev = createInitialState('sn-fx-missing', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        const next = cloneState(prev);
        next.snakes[0]!.alive = false;
        next.eliminated = [0];
        next.deathInfo = {};

        expect(() => computeStateUpdateEffects(prev, next, new Set())).toThrow(
            /Missing deathInfo for eliminated slot 0/
        );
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
        expect(effects.wallDeaths + effects.selfDeaths + effects.snakeCrashes.length).toBe(0);
    });

    it('emits wall deaths from deathInfo', () => {
        const prev = createInitialState('sn-fx-wall', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        const next = cloneState(prev);
        next.snakes[0]!.alive = false;
        next.snakes[0]!.path = [
            { x: 1, y: 50 },
            { x: 20, y: 50 }
        ];
        next.eliminated = [0];
        next.deathInfo = { 0: { cause: 'wall', x: 1, y: 50 } };

        const effects = computeStateUpdateEffects(prev, next, new Set());
        expect(effects.wallDeaths).toBe(1);
        expect(effects.selfDeaths).toBe(0);
        expect(effects.snakeCrashes).toHaveLength(0);
    });

    it('emits snake crash spawns with color and impact point', () => {
        const prev = createInitialState('sn-fx-crash', players, {
            boardPreset: 'small',
            snakeThickness: 10,
            totalRounds: 1
        });
        const next = cloneState(prev);
        next.snakes[0]!.alive = false;
        next.eliminated = [0];
        next.deathInfo = { 0: { cause: 'snake', x: 200, y: 150 } };

        const effects = computeStateUpdateEffects(prev, next, new Set());
        expect(effects.snakeCrashes).toEqual([
            { x: 200, y: 150, color: '#f00', thickness: 10 }
        ]);
        expect(effects.selfDeaths).toBe(0);
        expect(effects.wallDeaths).toBe(0);
    });

    it('emits self deaths without crash VFX', () => {
        const prev = createInitialState('sn-fx-self', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        const next = cloneState(prev);
        next.snakes[1]!.alive = false;
        next.eliminated = [1];
        next.deathInfo = { 1: { cause: 'self', x: 100, y: 100 } };

        const effects = computeStateUpdateEffects(prev, next, new Set());
        expect(effects.selfDeaths).toBe(1);
        expect(effects.snakeCrashes).toHaveLength(0);
    });

    it('re-emits death SFX after round reset clears eliminated', () => {
        const prev = createInitialState('sn-fx-rereset', players, {
            boardPreset: 'small',
            totalRounds: 2
        });
        const seen = new Set<number>();

        const death1 = cloneState(prev);
        death1.snakes[0]!.alive = false;
        death1.eliminated = [0];
        death1.deathInfo = { 0: { cause: 'wall', x: 1, y: 50 } };
        expect(computeStateUpdateEffects(prev, death1, seen).wallDeaths).toBe(1);
        expect(seen.has(0)).toBe(true);

        // Same id again while still eliminated → no duplicate SFX
        expect(computeStateUpdateEffects(death1, death1, seen).wallDeaths).toBe(0);

        // New round: eliminated cleared, then same player dies again
        const reset = cloneState(death1);
        reset.eliminated = [];
        reset.deathInfo = {};
        reset.snakes[0]!.alive = true;
        expect(computeStateUpdateEffects(death1, reset, seen).wallDeaths).toBe(0);
        expect(seen.has(0)).toBe(false);

        const death2 = cloneState(reset);
        death2.snakes[0]!.alive = false;
        death2.eliminated = [0];
        death2.deathInfo = { 0: { cause: 'wall', x: 1, y: 50 } };
        expect(computeStateUpdateEffects(reset, death2, seen).wallDeaths).toBe(1);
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
