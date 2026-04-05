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

    it('treats floating-point sum slightly over 100 as full allocation (reserve 0)', () => {
        expect(
            getReservePercent({
                rdPercent: 0.1 + 0.2,
                marketingPercent: 0.3,
                engineeringPercent: 99.4,
                manufacturingPercent: 0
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

    it('throws when sum exceeds 100 beyond floating-point tolerance', () => {
        expect(() =>
            getReservePercent({
                rdPercent: 50,
                marketingPercent: 50,
                engineeringPercent: 0.01,
                manufacturingPercent: 0
            })
        ).toThrow(/sum to 100.01/);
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
