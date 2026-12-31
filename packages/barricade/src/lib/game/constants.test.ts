import { describe, expect, it } from 'vitest';
import { PLAYER_COLOR_NAMES, PLAYER_COLORS, seatColorName } from './constants';

describe('player color names', () => {
    it('names match the green and orange hex seats', () => {
        expect(PLAYER_COLORS).toEqual(['#4ade80', '#fb923c']);
        expect(PLAYER_COLOR_NAMES).toEqual(['Green', 'Orange']);
        expect(seatColorName(0)).toBe('Green');
        expect(seatColorName(1)).toBe('Orange');
        expect(seatColorName(99)).toBe('Orange');
    });
});
