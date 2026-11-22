import { describe, expect, it } from 'vitest';
import { SOUNDS } from './audio/sounds';
import { solveResult } from './matchResult';

describe('solveResult', () => {
    const solved = {
        status: 'COMPLETED',
        winnerSlotIndex: 1,
        noWinner: false,
        dismissed: false
    };

    it('shows victory and the win fanfare to the solver', () => {
        expect(solveResult({ ...solved, mySlotIndex: 1 })).toEqual({
            show: true,
            localWon: true,
            fanfare: SOUNDS.GAME_WON
        });
    });

    it('shows defeat and the loss fanfare to non-winning guessers (Master UI overrides separately)', () => {
        expect(solveResult({ ...solved, mySlotIndex: 0 })).toEqual({
            show: true,
            localWon: false,
            fanfare: SOUNDS.GAME_LOST
        });
        expect(solveResult({ ...solved, mySlotIndex: 2 }).fanfare).toBe(SOUNDS.GAME_LOST);
        expect(solveResult({ ...solved, mySlotIndex: 2 }).localWon).toBe(false);
    });

    it('stays hidden after dismiss, while the match is active, and on a no-winner finish', () => {
        expect(solveResult({ ...solved, mySlotIndex: 1, dismissed: true }).show).toBe(false);
        expect(solveResult({ ...solved, status: 'ACTIVE', mySlotIndex: 1 }).show).toBe(false);
        expect(
            solveResult({
                ...solved,
                mySlotIndex: 0,
                noWinner: true,
                winnerSlotIndex: null
            }).show
        ).toBe(false);
    });
});
