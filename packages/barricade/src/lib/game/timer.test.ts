import { describe, expect, it } from 'vitest';
import { formatTimer, secsUntilTurnEnd } from './timer';

describe('timer', () => {
    it('secsUntilTurnEnd returns 0 when unset', () => {
        expect(secsUntilTurnEnd(null)).toBe(0);
        expect(secsUntilTurnEnd(undefined)).toBe(0);
    });

    it('secsUntilTurnEnd ceilings remaining seconds', () => {
        expect(secsUntilTurnEnd(1000 + 1500, 1000)).toBe(2);
        expect(secsUntilTurnEnd(1000 + 1000, 1000)).toBe(1);
        expect(secsUntilTurnEnd(1000, 1000)).toBe(0);
        expect(secsUntilTurnEnd(500, 1000)).toBe(0);
    });

    it('formatTimer pads seconds', () => {
        expect(formatTimer(0)).toBe('0:00');
        expect(formatTimer(5)).toBe('0:05');
        expect(formatTimer(65)).toBe('1:05');
        expect(formatTimer(180)).toBe('3:00');
    });
});
