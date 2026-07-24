import { describe, expect, it } from 'vitest';
import { createInitialState } from '$lib/game/state/SnakeStateFactory';
import { reduceSnake } from '$lib/game/actions/reduce';
import { resolveCollisions } from './collisions';
import type { Player } from '$lib/game/entities/gameTypes';

const players: Player[] = [
    { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
    { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
];

describe('snake rounds / collisions', () => {
    it('creates two living snakes at start length 2 widths', () => {
        const state = createInitialState('sn-test', players, {
            boardPreset: 'small',
            snakeThickness: 10,
            totalRounds: 1
        });
        expect(state.snakes[0]?.alive).toBe(true);
        expect(state.snakes[1]?.alive).toBe(true);
        expect(state.snakes[0]?.length).toBe(20);
        expect(state.foods.length).toBe(state.gameplaySettings.foodCount);
    });

    it('applies discrete turn by configured angle', () => {
        const state = createInitialState('sn-turn', players, {
            boardPreset: 'small',
            turnAngleDegrees: 90,
            totalRounds: 1
        });
        state.phase = 'playing';
        state.countdownTicksRemaining = 0;
        const before = state.snakes[0]!.heading;
        reduceSnake(state, { type: 'turn', slotIndex: 0, direction: 1 });
        expect(state.snakes[0]!.heading).toBeCloseTo(before + Math.PI / 2, 5);
    });

    it('mutual head-on kills both when equal length', () => {
        const state = createInitialState('sn-head', players, {
            boardPreset: 'small',
            snakeThickness: 10,
            headOnMode: 'mutual',
            totalRounds: 1,
            wrapBoard: true
        });
        state.phase = 'playing';
        const a = state.snakes[0]!;
        const b = state.snakes[1]!;
        a.path = [
            { x: 100, y: 100 },
            { x: 80, y: 100 }
        ];
        b.path = [
            { x: 105, y: 100 },
            { x: 125, y: 100 }
        ];
        a.length = 20;
        b.length = 20;

        resolveCollisions(state);

        expect(a.alive).toBe(false);
        expect(b.alive).toBe(false);
    });

    it('longerWins head-on keeps the longer snake', () => {
        const state = createInitialState('sn-long', players, {
            boardPreset: 'small',
            snakeThickness: 10,
            headOnMode: 'longerWins',
            totalRounds: 1,
            wrapBoard: true
        });
        state.phase = 'playing';
        const a = state.snakes[0]!;
        const b = state.snakes[1]!;
        a.path = [
            { x: 100, y: 100 },
            { x: 80, y: 100 }
        ];
        b.path = [
            { x: 105, y: 100 },
            { x: 125, y: 100 }
        ];
        a.length = 40;
        b.length = 20;

        resolveCollisions(state);

        expect(a.alive).toBe(true);
        expect(b.alive).toBe(false);
    });
});
