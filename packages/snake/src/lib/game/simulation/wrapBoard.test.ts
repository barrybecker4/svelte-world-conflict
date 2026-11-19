import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { simulateTick } from './tick';
import { resolveCollisions } from './collisions';
import { isPathBreak } from './geometry';
import type { Player } from '#lib/game/entities/gameTypes.js';

const solo: Player[] = [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false }];

describe('wrapBoard toroidal play', () => {
    it('survives driving off the right edge without dying', () => {
        const state = createInitialState('sn-wrap-edge', solo, {
            boardPreset: 'small',
            snakeThickness: 10,
            speed: 5,
            wrapBoard: true,
            totalRounds: 1,
            foodCount: 1
        });
        state.phase = 'playing';
        state.countdownTicksRemaining = 0;
        state.foods = [];
        const snake = state.snakes[0]!;
        snake.heading = 0;
        snake.path = [
            { x: state.arenaWidth - 5, y: state.arenaHeight / 2 },
            { x: state.arenaWidth - 25, y: state.arenaHeight / 2 }
        ];
        snake.length = 20;

        for (let i = 0; i < 30; i++) {
            simulateTick(state);
        }

        expect(snake.alive).toBe(true);
        expect(state.deathInfo?.[0]).toBeUndefined();
        expect(snake.path[0]!.x).toBeLessThan(state.arenaWidth / 2);
    });

    it('wraps head without creating a lethal cross-arena body segment', () => {
        const state = createInitialState('sn-wrap-seam', solo, {
            boardPreset: 'small',
            snakeThickness: 10,
            wrapBoard: true,
            totalRounds: 1,
            foodCount: 1
        });
        state.phase = 'playing';
        state.foods = [];
        const snake = state.snakes[0]!;
        // Head just past right edge; previous point still near the edge (pre-wrap seam).
        snake.path = [
            { x: state.arenaWidth + 2, y: 300 },
            { x: state.arenaWidth - 3, y: 300 }
        ];
        snake.length = 20;
        snake.heading = 0;

        resolveCollisions(state);

        expect(snake.alive).toBe(true);
        expect(snake.path[0]!.x).toBeCloseTo(2, 5);
        expect(snake.path.some(isPathBreak)).toBe(true);
        expect(state.deathInfo?.[0]).toBeUndefined();
    });

    it('still dies on wall when wrapBoard is off', () => {
        const state = createInitialState('sn-wall-edge', solo, {
            boardPreset: 'small',
            snakeThickness: 10,
            speed: 5,
            wrapBoard: false,
            totalRounds: 1,
            foodCount: 1
        });
        state.phase = 'playing';
        state.countdownTicksRemaining = 0;
        state.foods = [];
        const snake = state.snakes[0]!;
        snake.heading = 0;
        snake.path = [
            { x: state.arenaWidth - 5, y: state.arenaHeight / 2 },
            { x: state.arenaWidth - 25, y: state.arenaHeight / 2 }
        ];
        snake.length = 20;

        for (let i = 0; i < 30; i++) {
            simulateTick(state);
            if (!snake.alive) break;
        }

        expect(snake.alive).toBe(false);
        expect(state.deathInfo?.[0]?.cause).toBe('wall');
    });
});
