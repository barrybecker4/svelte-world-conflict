import { describe, expect, it } from 'vitest';
import { BOARD_COLS, BOARD_FRAME, BOARD_GAP, BOARD_PAD, BOARD_ROWS, fitCellSize } from './boardFit';

function boardSize(cell: number): { width: number; height: number } {
    const width = BOARD_FRAME + BOARD_PAD * 2 + BOARD_COLS * cell + (BOARD_COLS - 1) * BOARD_GAP;
    const height = BOARD_FRAME + BOARD_PAD * 2 + BOARD_ROWS * cell + (BOARD_ROWS - 1) * BOARD_GAP;
    return { width, height };
}

describe('fitCellSize', () => {
    it('uses the shorter viewport axis so cells stay square', () => {
        const wide = fitCellSize(1200, 700);
        const tall = fitCellSize(400, 900);
        expect(wide).toBe(46);
        expect(tall).toBe(32);
        expect(boardSize(wide).height).toBeLessThanOrEqual(700);
        expect(boardSize(wide).width).toBeLessThanOrEqual(1200);
        expect(boardSize(tall).width).toBeLessThanOrEqual(400);
        expect(boardSize(tall).height).toBeLessThanOrEqual(900);
    });

    it('grows when the stage grows and never returns a fractional cell', () => {
        expect(fitCellSize(800, 900)).toBeGreaterThan(fitCellSize(500, 600));
        expect(Number.isInteger(fitCellSize(1000, 800))).toBe(true);
    });
});
