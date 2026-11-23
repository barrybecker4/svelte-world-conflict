import { describe, expect, it } from 'vitest';
import { secondsLeft } from './countdown';

describe('secondsLeft', () => {
    it('rounds partial seconds up', () => {
        expect(secondsLeft(10_000, 2_100)).toBe(8);
    });

    it('never goes negative after the deadline', () => {
        expect(secondsLeft(1_000, 5_000)).toBe(0);
    });
});
