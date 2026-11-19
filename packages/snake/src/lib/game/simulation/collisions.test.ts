import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { reduceSnake } from '#lib/game/actions/reduce.js';
import { resolveCollisions } from './collisions';
import type { Player } from '#lib/game/entities/gameTypes.js';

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
        expect(state.deathInfo[0]?.cause).toBe('snake');
        expect(state.deathInfo[1]?.cause).toBe('snake');
        expect(state.deathInfo[0]?.x).toBeCloseTo(102.5, 5);
        expect(state.deathInfo[0]?.y).toBeCloseTo(100, 5);
    });

    it('records snake cause when head hits another body', () => {
        const state = createInitialState('sn-body-hit', players, {
            boardPreset: 'small',
            snakeThickness: 10,
            totalRounds: 1,
            wrapBoard: true
        });
        state.phase = 'playing';
        const a = state.snakes[0]!;
        const b = state.snakes[1]!;
        // A head into B's body (well past B's head skip region)
        a.path = [
            { x: 100, y: 104 },
            { x: 100, y: 124 }
        ];
        b.path = [
            { x: 160, y: 100 },
            { x: 40, y: 100 }
        ];
        a.length = 20;
        b.length = 120;

        resolveCollisions(state);

        expect(a.alive).toBe(false);
        expect(b.alive).toBe(true);
        expect(state.deathInfo[0]).toMatchObject({ cause: 'snake', x: 100, y: 104 });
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

    it('longerWins equal-length head-on kills both', () => {
        const state = createInitialState('sn-long-eq', players, {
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
        a.length = 30;
        b.length = 30;

        resolveCollisions(state);

        expect(a.alive).toBe(false);
        expect(b.alive).toBe(false);
    });

    it('kills on self-collision beyond neck grace', () => {
        const state = createInitialState('sn-self', players, {
            boardPreset: 'small',
            snakeThickness: 10,
            totalRounds: 1,
            wrapBoard: true
        });
        state.phase = 'playing';
        const a = state.snakes[0]!;
        // Head into own body well past neck skip (1.5 * thickness = 15)
        a.path = [
            { x: 100, y: 100 },
            { x: 100, y: 120 },
            { x: 140, y: 120 },
            { x: 140, y: 100 },
            { x: 100, y: 100 }
        ];
        a.length = 160;
        // Place head slightly into the far segment
        a.path[0] = { x: 120, y: 100 };

        resolveCollisions(state);

        expect(a.alive).toBe(false);
        expect(state.deathInfo[0]?.cause).toBe('self');
    });

    it('records wrap-aware midpoint for head-on across seam', () => {
        const state = createInitialState('sn-wrap-mid', players, {
            boardPreset: 'small',
            snakeThickness: 10,
            headOnMode: 'mutual',
            totalRounds: 1,
            wrapBoard: true
        });
        state.phase = 'playing';
        const w = state.gameplaySettings.arenaWidth;
        const a = state.snakes[0]!;
        const b = state.snakes[1]!;
        a.path = [
            { x: 2, y: 100 },
            { x: 22, y: 100 }
        ];
        b.path = [
            { x: w - 2, y: 100 },
            { x: w - 22, y: 100 }
        ];
        a.length = 20;
        b.length = 20;

        resolveCollisions(state);

        expect(a.alive).toBe(false);
        expect(b.alive).toBe(false);
        // Midpoint of shorter wrap path near x=0 / x=w
        const midX = state.deathInfo[0]!.x;
        expect(midX < 10 || midX > w - 10).toBe(true);
    });
});
