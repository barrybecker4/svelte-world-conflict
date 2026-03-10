import { describe, it, expect } from 'vitest';
import { roundTo1SignificantDigit, getMaxLobbyDollars } from '../maxLobby';

describe('roundTo1SignificantDigit', () => {
    it('returns 0 for zero or negative', () => {
        expect(roundTo1SignificantDigit(0)).toBe(0);
        expect(roundTo1SignificantDigit(-100)).toBe(0);
    });

    it('rounds to one significant digit', () => {
        expect(roundTo1SignificantDigit(12345)).toBe(10000);
        expect(roundTo1SignificantDigit(567890)).toBe(600000);
        expect(roundTo1SignificantDigit(9999)).toBe(10000);
        expect(roundTo1SignificantDigit(100)).toBe(100);
        expect(roundTo1SignificantDigit(99)).toBe(100);
    });
});

describe('getMaxLobbyDollars', () => {
    it('returns 0 for zero or negative cash', () => {
        expect(getMaxLobbyDollars(0)).toBe(0);
        expect(getMaxLobbyDollars(-1000)).toBe(0);
    });

    it('returns 10% of cash rounded to 1 significant digit', () => {
        expect(getMaxLobbyDollars(1_000_000)).toBe(100_000); // 10% = 100k, 1 sig fig = 100k
        expect(getMaxLobbyDollars(50_000_000)).toBe(5_000_000); // 10% = 5M, 1 sig fig = 5M
        expect(getMaxLobbyDollars(123_456)).toBe(10_000); // 10% = 12345.6, 1 sig fig = 10000
        expect(getMaxLobbyDollars(5_000)).toBe(500); // 10% = 500, 1 sig fig = 500
    });
});
