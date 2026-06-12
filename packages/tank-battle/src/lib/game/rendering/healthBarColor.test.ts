import { describe, expect, it } from 'vitest';
import { healthBarColor } from './healthBarColor';

describe('healthBarColor', () => {
    it('returns green at full health', () => {
        expect(healthBarColor(1)).toBe('rgb(74, 222, 128)');
    });

    it('returns yellow at half health', () => {
        expect(healthBarColor(0.5)).toBe('rgb(250, 204, 21)');
    });

    it('returns red at zero health', () => {
        expect(healthBarColor(0)).toBe('rgb(248, 113, 113)');
    });
});
