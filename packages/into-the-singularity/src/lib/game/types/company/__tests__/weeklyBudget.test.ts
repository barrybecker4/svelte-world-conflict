import { describe, it, expect } from 'vitest';
import { createEmptyHiringPlan, getReservePercent } from '../weeklyBudget';

describe('getReservePercent', () => {
    it('returns 100 minus the four discretionary percents', () => {
        expect(
            getReservePercent({
                rdPercent: 20,
                marketingPercent: 20,
                engineeringPercent: 20,
                manufacturingPercent: 20
            })
        ).toBe(20);
    });

    it('returns 0 when discretionary total is 100', () => {
        expect(
            getReservePercent({
                rdPercent: 25,
                marketingPercent: 25,
                engineeringPercent: 25,
                manufacturingPercent: 25
            })
        ).toBe(0);
    });

    it('returns 100 when all four discretionary percents are 0', () => {
        expect(
            getReservePercent({
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 0,
                manufacturingPercent: 0
            })
        ).toBe(100);
    });

    it('throws when discretionary sum exceeds 100', () => {
        expect(() =>
            getReservePercent({
                rdPercent: 30,
                marketingPercent: 30,
                engineeringPercent: 30,
                manufacturingPercent: 30
            })
        ).toThrow(/sum to 120/);
    });

    it('throws when a percent is negative', () => {
        expect(() =>
            getReservePercent({
                rdPercent: -1,
                marketingPercent: 0,
                engineeringPercent: 0,
                manufacturingPercent: 0
            })
        ).toThrow(/rdPercent must be >= 0/);
    });

    it('throws when a percent is NaN', () => {
        expect(() =>
            getReservePercent({
                rdPercent: NaN,
                marketingPercent: 0,
                engineeringPercent: 0,
                manufacturingPercent: 0
            })
        ).toThrow(/rdPercent must be finite/);
    });
});

describe('createEmptyHiringPlan', () => {
    it('returns all-zero hiring slots', () => {
        expect(createEmptyHiringPlan()).toEqual({
            humans: 0,
            aiAssistants: 0,
            aiWorkers: 0,
            aiManagers: 0,
            aiExecutives: 0
        });
    });
});
