import { describe, expect, it } from 'vitest';
import type { Player } from '$lib/game/entities/gameTypes';
import { createInitialState } from '$lib/game/state/SnakeStateFactory';
import { processSnakeAI } from './SnakeAI';

const players: Player[] = [
    { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
    { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'medium' }
];

describe('processSnakeAI', () => {
    it('does not spam turns every tick when seeking food', () => {
        const state = createInitialState('sn-ai', players, {
            boardPreset: 'medium',
            turnAngleDegrees: 90,
            snakeThickness: 8,
            totalRounds: 1
        });
        state.phase = 'playing';
        state.countdownTicksRemaining = 0;

        const snake = state.snakes[1]!;
        let turns = 0;
        let prev = snake.heading;

        for (let i = 0; i < 40; i++) {
            processSnakeAI(state);
            if (snake.heading !== prev) {
                turns += 1;
                prev = snake.heading;
            }
        }

        // Cooldown (~12 ticks) means at most a few voluntary turns in 40 ticks.
        expect(turns).toBeLessThanOrEqual(4);
    });

    it('turns away when straight path hits own body', () => {
        const state = createInitialState('sn-ai-body', players, {
            boardPreset: 'small',
            turnAngleDegrees: 90,
            snakeThickness: 10,
            wrapBoard: true,
            totalRounds: 1
        });
        state.phase = 'playing';
        state.foods = []; // avoid ranking turns by food

        const snake = state.snakes[1]!;
        // Head at (200,200) facing +x; own body crosses directly ahead at x=240.
        snake.heading = 0;
        snake.length = 200;
        snake.path = [
            { x: 200, y: 200 },
            { x: 120, y: 200 },
            { x: 120, y: 280 },
            { x: 240, y: 280 },
            { x: 240, y: 120 }
        ];

        const before = snake.heading;
        processSnakeAI(state);
        expect(snake.heading).not.toBe(before);
    });
});

