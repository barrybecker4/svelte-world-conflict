import { describe, expect, it } from 'vitest';
import { createInitialState } from '$lib/game/state/SnakeStateFactory';
import type { Player } from '$lib/game/entities/gameTypes';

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
