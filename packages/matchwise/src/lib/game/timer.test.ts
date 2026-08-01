import { describe, expect, it } from 'vitest';
import { formatTimer, isTimedExpired, secsUntilEndsAt } from './timer';

describe('secsUntilEndsAt', () => {
    it('returns 0 for null/undefined', () => {
        expect(secsUntilEndsAt(null)).toBe(0);
        expect(secsUntilEndsAt(undefined)).toBe(0);
    });

    it('ceils remaining seconds', () => {
        expect(secsUntilEndsAt(1000 + 1500, 1000)).toBe(2);
        expect(secsUntilEndsAt(1000 - 1, 1000)).toBe(0);
    });
});

describe('formatTimer', () => {
    it('formats m:ss', () => {
        expect(formatTimer(0)).toBe('0:00');
        expect(formatTimer(65)).toBe('1:05');
        expect(formatTimer(300)).toBe('5:00');
    });
});

describe('isTimedExpired', () => {
    it('is true when now >= endsAt', () => {
        expect(isTimedExpired(1000, 1000)).toBe(true);
        expect(isTimedExpired(1000, 999)).toBe(false);
        expect(isTimedExpired(null, 1000)).toBe(false);
    });
});
