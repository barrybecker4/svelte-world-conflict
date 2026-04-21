import { describe, it, expect } from 'vitest';
import { getAiPayrollTargetPercent } from '../aiPayrollSchedule';

describe('getAiPayrollTargetPercent', () => {
    it('easy: no AI payroll before 2027 or when AI not cost-effective', () => {
        expect(getAiPayrollTargetPercent('easy', 2026, true)).toBe(0);
        expect(getAiPayrollTargetPercent('easy', 2030, false)).toBe(0);
    });

    it('easy: small payroll when cost-effective from 2027', () => {
        expect(getAiPayrollTargetPercent('easy', 2027, true)).toBe(5);
    });

    it('medium: ramps with calendar when cost-effective', () => {
        expect(getAiPayrollTargetPercent('medium', 2026, true)).toBe(5);
        expect(getAiPayrollTargetPercent('medium', 2035, true)).toBeGreaterThan(10);
    });

    it('hard: high ceiling late game', () => {
        expect(getAiPayrollTargetPercent('hard', 2023, true)).toBe(0);
        expect(getAiPayrollTargetPercent('hard', 2026, true)).toBe(90);
        expect(getAiPayrollTargetPercent('hard', 2037, true)).toBe(98);
        expect(getAiPayrollTargetPercent('hard', 2050, true)).toBe(99);
    });
});
