import { describe, expect, it } from 'vitest';
import { playerColorGlow } from '../playerBadgeUtils';

describe('playerColorGlow', () => {
    it('converts hex to rgba at the given alpha', () => {
        expect(playerColorGlow('#dc2626', 0.75)).toBe('rgba(220, 38, 38, 0.75)');
        expect(playerColorGlow('#059669', 0.75)).toBe('rgba(5, 150, 105, 0.75)');
    });

    it('expands 3-digit hex', () => {
        expect(playerColorGlow('#f00', 0.5)).toBe('rgba(255, 0, 0, 0.5)');
    });
});
