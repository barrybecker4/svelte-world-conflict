import { describe, expect, it } from 'vitest';
import { accuracyScore, calibrationScore, totalScore } from './scoring';

describe('scoring', () => {
    it('accuracyScore is perfect at exact match', () => {
        expect(accuracyScore(1000, 1000)).toBe(50);
    });

    it('accuracyScore drops with log distance', () => {
        expect(accuracyScore(100, 1000)).toBe(30);
        expect(accuracyScore(10, 1000)).toBe(10);
    });

    it('calibrationScore is zero when interval misses truth', () => {
        expect(calibrationScore(1, 10, 100)).toBe(0);
    });

    it('calibrationScore rewards narrow containing intervals', () => {
        expect(calibrationScore(500, 2000, 1000)).toBeGreaterThan(0);
    });

    it('totalScore sums parts', () => {
        const t = totalScore(1000, 500, 2000, 1000);
        expect(t).toBe(accuracyScore(1000, 1000) + calibrationScore(500, 2000, 1000));
    });

    it('guards invalid numbers', () => {
        expect(accuracyScore(-1, 10)).toBe(0);
        expect(calibrationScore(0, 10, 5)).toBe(0);
    });
});
