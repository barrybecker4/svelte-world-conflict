import { describe, expect, it } from 'vitest';
import { deserializeTransitionDateIfPresent } from '../bitcoinStandardTransition';

describe('deserializeTransitionDateIfPresent', () => {
    it('returns null for null or undefined', () => {
        expect(deserializeTransitionDateIfPresent(null)).toBeNull();
        expect(deserializeTransitionDateIfPresent(undefined)).toBeNull();
    });

    it('returns same Date instance when passed a Date', () => {
        const d = new Date('2030-06-01T00:00:00.000Z');
        expect(deserializeTransitionDateIfPresent(d)).toBe(d);
    });

    it('parses valid ISO strings', () => {
        const d = deserializeTransitionDateIfPresent('2030-06-01T00:00:00.000Z');
        expect(d?.toISOString()).toBe('2030-06-01T00:00:00.000Z');
    });

    it('throws on invalid date string', () => {
        expect(() => deserializeTransitionDateIfPresent('not-a-date')).toThrow(/Invalid date string/);
    });
});
