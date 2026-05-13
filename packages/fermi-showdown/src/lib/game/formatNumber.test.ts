import { describe, expect, it } from 'vitest';
import { formatFermiNumber } from './formatNumber';

describe('formatFermiNumber', () => {
    it('uses B for billion (10^9)', () => {
        expect(formatFermiNumber(1e9)).toBe('1.00B');
        expect(formatFermiNumber(3.16e8 * 10)).toMatch(/^3\.\d+B$/);
    });

    it('uses M for million', () => {
        expect(formatFermiNumber(1e6)).toBe('1.00M');
    });
});
