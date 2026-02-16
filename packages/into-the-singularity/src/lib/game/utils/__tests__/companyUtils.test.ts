import { describe, it, expect } from 'vitest';
import { formatEmployeeCount } from '../companyUtils';

describe('formatEmployeeCount', () => {
    it('formats count below 1000 as plain number', () => {
        expect(formatEmployeeCount(0)).toBe('0');
        expect(formatEmployeeCount(1)).toBe('1');
        expect(formatEmployeeCount(999)).toBe('999');
    });

    it('formats 1000 to under 1e6 with comma separators', () => {
        expect(formatEmployeeCount(1000)).toBe('1,000');
        expect(formatEmployeeCount(999999)).toBe('999,999');
    });

    it('formats 1e6 and above with compact suffix (M, B, T, Q)', () => {
        expect(formatEmployeeCount(1e6)).toBe('1.00M');
        expect(formatEmployeeCount(4.879866877e9)).toBe('4.88B');
        expect(formatEmployeeCount(576.483341825e9)).toBe('576.48B');
    });
});
