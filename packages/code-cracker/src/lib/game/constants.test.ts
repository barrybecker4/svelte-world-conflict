import { describe, expect, it } from 'vitest';
import { PALETTE, PALETTE_NAMES, colorName } from './constants';

describe('colorName', () => {
    it('names every palette color', () => {
        expect(PALETTE_NAMES).toHaveLength(PALETTE.length);
        expect(colorName(0)).toBe('Red');
        expect(colorName(3)).toBe('Gold');
    });

    it('falls back to a 1-based label outside the palette', () => {
        expect(colorName(9)).toBe('Color 10');
    });
});
