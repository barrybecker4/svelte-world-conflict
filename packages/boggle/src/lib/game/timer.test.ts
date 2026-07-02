import { describe, it, expect } from 'vitest';
import { formatTimer, secsUntilPhaseEnd } from './timer';

describe('timer', () => {
    it('computes seconds until phase end', () => {
        const now = 1_000_000;
        expect(secsUntilPhaseEnd(undefined, now)).toBe(0);
        expect(secsUntilPhaseEnd(now + 1500, now)).toBe(2);
        expect(secsUntilPhaseEnd(now - 1, now)).toBe(0);
    });

    it('formats mm:ss', () => {
        expect(formatTimer(0)).toBe('0:00');
        expect(formatTimer(65)).toBe('1:05');
        expect(formatTimer(600)).toBe('10:00');
    });
});
