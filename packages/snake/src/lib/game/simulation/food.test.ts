import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { tryEatFood } from './food';

const players: Player[] = [{ slotIndex: 0, name: 'Solo', color: '#f00', isAI: false }];

describe('food spawn kind', () => {
    it('spawns only apples when foodKind is apple', () => {
        const state = createInitialState('sn-food-apple', players, {
            boardPreset: 'small',
            foodCount: 5,
            foodKind: 'apple',
            totalRounds: 1
        });
        expect(state.foods.length).toBeGreaterThan(0);
        expect(state.foods.every(f => f.kind === 'apple')).toBe(true);
    });

    it('spawns only rats when foodKind is rat', () => {
        const state = createInitialState('sn-food-rat', players, {
            boardPreset: 'small',
            foodCount: 5,
            foodKind: 'rat',
            totalRounds: 1
        });
        expect(state.foods.length).toBeGreaterThan(0);
        expect(state.foods.every(f => f.kind === 'rat')).toBe(true);
    });
});

describe('tryEatFood', () => {
    it('grows snake and updates peakLength', () => {
        const state = createInitialState('sn-eat', players, {
            boardPreset: 'small',
            snakeThickness: 10,
            growthPerFood: 2,
            foodCount: 1,
            totalRounds: 1
        });
        const snake = state.snakes[0]!;
        const before = snake.length;
        state.foods = [{ id: 99, x: snake.path[0]!.x, y: snake.path[0]!.y, kind: 'apple' }];
        expect(tryEatFood(state, snake)).toBe(true);
        expect(snake.length).toBe(before + 20);
        expect(state.peakLength[0]).toBe(snake.length);
        expect(state.foods.length).toBe(1); // replenished
        expect(state.foods[0]!.id).not.toBe(99);
        expect(state.lastProgressTick).toBe(state.tick);
    });

    it('eats across wrap edge when wrapBoard is on', () => {
        const state = createInitialState('sn-eat-wrap', players, {
            boardPreset: 'small',
            snakeThickness: 10,
            wrapBoard: true,
            foodCount: 1,
            totalRounds: 1
        });
        const snake = state.snakes[0]!;
        const w = state.gameplaySettings.arenaWidth;
        snake.path = [
            { x: 2, y: 100 },
            { x: 22, y: 100 }
        ];
        state.foods = [{ id: 1, x: w - 2, y: 100, kind: 'apple' }];
        expect(tryEatFood(state, snake)).toBe(true);
    });
});
