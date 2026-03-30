import { describe, it, expect } from 'vitest';
import { getCalendarYearFromGameDate, getGameCurrentDate } from '../periodic/gameCurrentDate';

describe('gameCurrentDate', () => {
    it('getGameCurrentDate returns simulation date reference', () => {
        const d = new Date('2026-01-01T00:00:00Z');
        expect(getGameCurrentDate({ currentDate: d })).toBe(d);
    });

    it('getCalendarYearFromGameDate returns null for invalid date', () => {
        expect(getCalendarYearFromGameDate(new Date(Number.NaN))).toBeNull();
    });

    it('getCalendarYearFromGameDate returns integer year when valid', () => {
        expect(getCalendarYearFromGameDate(new Date('2028-07-15T00:00:00Z'))).toBe(2028);
    });
});
