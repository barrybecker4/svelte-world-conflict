import { describe, expect, it } from 'vitest';
import { isCorrectLockedCell } from './correctCellLock';

describe('isCorrectLockedCell', () => {
    it('locks when another player holds the correct digit', () => {
        expect(isCorrectLockedCell(0, 5, 0, 1, 5)).toBe(true);
        expect(isCorrectLockedCell(7, 5, 0, 1, 5)).toBe(true);
    });

    it('does not lock same value, same player, wrong digit, or uncredited cell', () => {
        expect(isCorrectLockedCell(5, 5, 0, 1, 5)).toBe(false);
        expect(isCorrectLockedCell(0, 5, 1, 1, 5)).toBe(false);
        expect(isCorrectLockedCell(0, 4, 0, 1, 5)).toBe(false);
        expect(isCorrectLockedCell(0, 5, -1, 1, 5)).toBe(false);
        expect(isCorrectLockedCell(0, 5, 0, 1, undefined)).toBe(false);
    });
});
