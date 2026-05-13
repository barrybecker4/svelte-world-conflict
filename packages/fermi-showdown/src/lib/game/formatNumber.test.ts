import { describe, expect, it } from 'vitest';
import {
    describeFermiNumber,
    formatFermiNumber,
    formatThumbTooltipNumber,
    THUMB_TOOLTIP_EXP_LOWER,
    THUMB_TOOLTIP_EXP_UPPER
} from './formatNumber';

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

describe('formatThumbTooltipNumber', () => {
    it('uses 3 significant digits with comma grouping in the normal range', () => {
        expect(formatThumbTooltipNumber(1_234_567)).toBe('1,230,000');
        expect(formatThumbTooltipNumber(7_603_262_769)).toBe('7,600,000,000');
        expect(formatThumbTooltipNumber(THUMB_TOOLTIP_EXP_UPPER)).toBe(
            '1,000,000,000,000,000'
        );
        expect(formatThumbTooltipNumber(THUMB_TOOLTIP_EXP_LOWER)).toBe(
            '0.0000000000001'
        );
    });

    it('rounds slider float noise to 3 significant digits', () => {
        expect(formatThumbTooltipNumber(59.02010801718442)).toBe('59');
    });

    it('formats small positives with at most 3 significant digits', () => {
        expect(formatThumbTooltipNumber(0.004567)).toMatch(/^0\.00457$/);
    });

    it('uses exponential with 3 significant figures outside bounds', () => {
        expect(formatThumbTooltipNumber(2e15)).toMatch(/^2\.00e\+15$/);
        expect(formatThumbTooltipNumber(1e-14)).toMatch(/^1\.00e-14$/);
    });

    it('handles non-positive', () => {
        expect(formatThumbTooltipNumber(0)).toBe('—');
        expect(formatThumbTooltipNumber(-3)).toBe('—');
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
