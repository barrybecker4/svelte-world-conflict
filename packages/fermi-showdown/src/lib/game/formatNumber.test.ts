import { describe, expect, it } from 'vitest';
import { describeFermiNumber, formatFermiNumber } from './formatNumber';

describe('formatFermiNumber', () => {
    it('uses B for billion (10^9)', () => {
        expect(formatFermiNumber(1e9)).toBe('1.00B');
        expect(formatFermiNumber(3.16e8 * 10)).toMatch(/^3\.\d+B$/);
    });

    it('uses M for million', () => {
        expect(formatFermiNumber(1e6)).toBe('1.00M');
    });

    it('uses ×10^ exponent when past quadrillion suffix range', () => {
        expect(formatFermiNumber(1e24)).toBe('1×10^24');
        expect(formatFermiNumber(1.77e20)).toMatch(/^1\.8×10\^20$/);
    });

    it('uses scientific for integers past MAX_SAFE_INTEGER', () => {
        expect(formatFermiNumber(5e19)).toMatch(/^5×10\^19$/);
    });
});

describe('describeFermiNumber', () => {
    it('explains billions with digit grouping when safe', () => {
        expect(describeFermiNumber(1e9)).toContain('billion');
        expect(describeFermiNumber(1e9)).toContain('1,000,000,000');
    });

    it('spells out trillions with digit grouping for 2.22T scale', () => {
        const v = 2.22e12;
        expect(describeFermiNumber(v)).toContain('trillion');
        expect(describeFermiNumber(v)).toMatch(/2,220,000,000,000/);
        expect(formatFermiNumber(v)).toMatch(/^2\.22T$/);
    });

    it('describes sub-thousand values', () => {
        expect(describeFermiNumber(42)).toContain('42');
        expect(describeFermiNumber(3.5)).toContain('between 1 and 10');
    });

    it('explains huge values with powers of ten in plain language', () => {
        const v = 5e19;
        expect(describeFermiNumber(v)).toContain('5×10^19');
        expect(describeFermiNumber(v)).toMatch(/zeros after it|powers of ten/i);
    });

    it('uses simple ten-to-the wording when mantissa is 1', () => {
        expect(describeFermiNumber(1e24)).toMatch(/ten to the 24/);
        expect(describeFermiNumber(1e24)).toContain('1×10^24');
    });

    it('handles non-positive', () => {
        expect(describeFermiNumber(0)).toMatch(/not a positive/i);
        expect(describeFermiNumber(-1)).toMatch(/not a positive/i);
    });
});
