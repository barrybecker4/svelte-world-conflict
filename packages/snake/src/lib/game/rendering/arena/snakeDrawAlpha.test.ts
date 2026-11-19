import { describe, expect, it } from 'vitest';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { playersInDrawOrder } from '#lib/game/rendering/arena/drawSnakes.js';
import { snakeDrawAlpha } from '#lib/game/rendering/arena/snakeDrawAlpha.js';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';

const players3: Player[] = [
    { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
    { slotIndex: 1, name: 'B', color: '#0f0', isAI: false },
    { slotIndex: 2, name: 'C', color: '#00f', isAI: false }
];

describe('snakeDrawAlpha', () => {
    const fadeMax = SNAKE_CONSTANTS.FADE_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;

    it('is fully opaque when alive', () => {
        expect(snakeDrawAlpha(true, 0)).toBe(1);
        expect(snakeDrawAlpha(true, fadeMax)).toBe(1);
    });

    it('scales with remaining fade ticks and clamps', () => {
        expect(snakeDrawAlpha(false, fadeMax)).toBe(1);
        expect(snakeDrawAlpha(false, fadeMax / 2)).toBeCloseTo(0.5);
        expect(snakeDrawAlpha(false, 0)).toBe(0);
        expect(snakeDrawAlpha(false, fadeMax * 2)).toBe(1);
    });
});

describe('playersInDrawOrder', () => {
    it('draws the local player last when present', () => {
        const state = createInitialState('draw-order-3', players3, {
            boardPreset: 'small',
            totalRounds: 1
        });
        const order = playersInDrawOrder(state, 1).map(p => p.slotIndex);
        expect(order.at(-1)).toBe(1);
        expect(order.slice(0, -1).sort()).toEqual([0, 2]);
    });

    it('keeps original order when spectating', () => {
        const state = createInitialState('draw-order-2', players3.slice(0, 2), {
            boardPreset: 'small',
            totalRounds: 1
        });
        const order = playersInDrawOrder(state, null).map(p => p.slotIndex);
        expect(order).toEqual(state.players.map(p => p.slotIndex));
    });
});
