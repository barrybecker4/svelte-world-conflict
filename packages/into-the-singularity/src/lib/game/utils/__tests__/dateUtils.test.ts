import { describe, it, expect } from 'vitest';
import {
    addDays,
    getDayOfYear,
    daysBetween,
    shouldUpdateQuarterly,
    shouldUpdateMonthly,
    shouldUpdateAnnually,
    shouldUpdateFedMeeting,
    calculateEndDate,
    resolveYearsRandomDuration
} from '../dateUtils';

describe('daysBetween', () => {
    it('returns 0 for same day', () => {
        const d = new Date('2025-06-15');
        expect(daysBetween(d, d)).toBe(0);
    });

    it('returns positive when end is after start', () => {
        const start = new Date('2025-06-01');
        const end = new Date('2025-06-15');
        expect(daysBetween(start, end)).toBe(14);
    });

    it('returns negative when end is before start', () => {
        const start = new Date('2025-06-15');
        const end = new Date('2025-06-01');
        expect(daysBetween(start, end)).toBe(-14);
    });
});

describe('addDays', () => {
    it('adds positive days', () => {
        const d = new Date(2025, 5, 15); // June 15 local
        const result = addDays(d, 10);
        expect(result.getDate()).toBe(25);
        expect(result.getMonth()).toBe(5);
        expect(d.getDate()).toBe(15);
    });

    it('adds negative days', () => {
        const d = new Date(2025, 5, 15);
        const result = addDays(d, -5);
        expect(result.getDate()).toBe(10);
    });
});

describe('getDayOfYear', () => {
    it('returns 1 for Jan 1', () => {
        expect(getDayOfYear(new Date(2025, 0, 1))).toBe(1);
    });

    it('returns 365 for Dec 31 in non-leap year', () => {
        expect(getDayOfYear(new Date(2025, 11, 31))).toBe(365);
    });

    it('returns 366 for Dec 31 in leap year', () => {
        expect(getDayOfYear(new Date(2024, 11, 31))).toBe(366);
    });
});

describe('shouldUpdateQuarterly', () => {
    it('returns true when lastUpdate is undefined', () => {
        expect(shouldUpdateQuarterly(undefined, new Date('2025-06-15'))).toBe(true);
    });

    it('returns true when 91+ days have passed', () => {
        const last = new Date('2025-01-01');
        const current = new Date('2025-04-15');
        expect(shouldUpdateQuarterly(last, current)).toBe(true);
    });

    it('returns false when fewer than 91 days have passed', () => {
        const last = new Date('2025-04-01');
        const current = new Date('2025-05-01');
        expect(shouldUpdateQuarterly(last, current)).toBe(false);
    });

    it('accepts string date', () => {
        expect(shouldUpdateQuarterly('2025-01-01', new Date('2025-04-15'))).toBe(true);
    });
});

describe('shouldUpdateMonthly', () => {
    it('returns true when 30+ days have passed', () => {
        const last = new Date('2025-01-01');
        const current = new Date('2025-02-15');
        expect(shouldUpdateMonthly(last, current)).toBe(true);
    });

    it('returns false when fewer than 30 days have passed', () => {
        const last = new Date('2025-02-01');
        const current = new Date('2025-02-15');
        expect(shouldUpdateMonthly(last, current)).toBe(false);
    });
});

describe('shouldUpdateAnnually', () => {
    it('returns true when 365+ days have passed', () => {
        const last = new Date('2024-01-01');
        const current = new Date('2025-01-15');
        expect(shouldUpdateAnnually(last, current)).toBe(true);
    });

    it('returns false when fewer than 365 days have passed', () => {
        const last = new Date('2025-01-01');
        const current = new Date('2025-06-15');
        expect(shouldUpdateAnnually(last, current)).toBe(false);
    });
});

describe('shouldUpdateFedMeeting', () => {
    it('returns true when 42+ days have passed', () => {
        const last = new Date('2025-01-01');
        const current = new Date('2025-02-20');
        expect(shouldUpdateFedMeeting(last, current)).toBe(true);
    });

    it('returns false when fewer than 42 days have passed', () => {
        const last = new Date('2025-02-01');
        const current = new Date('2025-02-15');
        expect(shouldUpdateFedMeeting(last, current)).toBe(false);
    });
});

describe('calculateEndDate', () => {
    const start = new Date(2025, 5, 15); // June 15 local

    it('returns null for instant duration', () => {
        expect(calculateEndDate(start, { type: 'instant' })).toBeNull();
    });

    it('adds days', () => {
        const end = calculateEndDate(start, { type: 'days', count: 10 });
        expect(end).not.toBeNull();
        expect(end!.getDate()).toBe(25);
    });

    it('adds weeks', () => {
        const end = calculateEndDate(start, { type: 'weeks', count: 2 });
        expect(end).not.toBeNull();
        expect(daysBetween(start, end!)).toBe(14);
    });

    it('adds months', () => {
        const end = calculateEndDate(start, { type: 'months', count: 1 });
        expect(end).not.toBeNull();
        expect(end!.getMonth()).toBe(6);
        expect(end!.getDate()).toBe(15);
    });

    it('adds years', () => {
        const end = calculateEndDate(start, { type: 'years', count: 1 });
        expect(end).not.toBeNull();
        expect(end!.getFullYear()).toBe(2026);
        expect(end!.getMonth()).toBe(5);
        expect(end!.getDate()).toBe(15);
    });

    it('throws if years_random is not resolved first', () => {
        expect(() => calculateEndDate(start, { type: 'years_random', min: 3, max: 10 })).toThrow();
    });
});

describe('resolveYearsRandomDuration', () => {
    it('maps years_random to concrete years using rng in [min, max]', () => {
        const r = resolveYearsRandomDuration({ type: 'years_random', min: 3, max: 10 }, () => 0);
        expect(r.concrete).toEqual({ type: 'years', count: 3 });
        expect(r.yearsPicked).toBe(3);
    });

    it('can pick max years with rng near 1', () => {
        const r = resolveYearsRandomDuration({ type: 'years_random', min: 3, max: 10 }, () => 0.9999);
        expect(r.yearsPicked).toBe(10);
    });

    it('passes through fixed years with yearsPicked', () => {
        expect(resolveYearsRandomDuration({ type: 'years', count: 2 })).toEqual({
            concrete: { type: 'years', count: 2 },
            yearsPicked: 2
        });
    });
});
