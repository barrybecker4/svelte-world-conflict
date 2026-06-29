import { describe, expect, it } from 'vitest';
import { BOGGLE_DICE, shakeBoard } from './dice';

describe('dice', () => {
    it('has 16 standard dice', () => {
        expect(BOGGLE_DICE).toHaveLength(16);
        for (const die of BOGGLE_DICE) {
            expect(die.length).toBeGreaterThanOrEqual(6);
        }
    });

    it('produces deterministic grid for seed', () => {
        const a = shakeBoard(42);
        const b = shakeBoard(42);
        expect(a.grid).toEqual(b.grid);
        expect(a.diceSeed).toBe(42);
    });

    it('produces 4x4 grid', () => {
        const { grid } = shakeBoard(1);
        expect(grid).toHaveLength(4);
        for (const row of grid) {
            expect(row).toHaveLength(4);
        }
    });
});
