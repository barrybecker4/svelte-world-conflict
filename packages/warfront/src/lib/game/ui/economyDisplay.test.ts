import { describe, expect, it } from 'vitest';
import { formatRate, formatResourceStock, formatSignedRate } from '$lib/game/ui/economyDisplay';

describe('economyDisplay', () => {
    it('formats stock and rates', () => {
        expect(formatResourceStock(500)).toBe('500');
        expect(formatResourceStock(1500)).toBe('1.5k');
        expect(formatSignedRate(12.34)).toBe('+12.3');
        expect(formatSignedRate(-2)).toBe('-2');
        expect(formatRate(12.5)).toBe('12.5');
        expect(formatRate(12)).toBe('12');
    });
});
