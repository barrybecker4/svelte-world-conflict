import { describe, expect, it } from 'vitest';
import { isCrackedGuess, shouldCelebrateCrack } from './crackedRow.js';

describe('isCrackedGuess', () => {
    it('is true when black equals positions', () => {
        expect(isCrackedGuess({ black: 4, white: 0 }, 4)).toBe(true);
    });

    it('is false when any peg is wrong', () => {
        expect(isCrackedGuess({ black: 3, white: 1 }, 4)).toBe(false);
    });
});

describe('shouldCelebrateCrack', () => {
    it('is true when entering completed with a winner', () => {
        expect(
            shouldCelebrateCrack({
                previousStatus: 'ACTIVE',
                status: 'COMPLETED',
                noWinner: false,
                winnerSlotIndex: 2
            })
        ).toBe(true);
    });

    it('is false on cold load of an already-completed game', () => {
        expect(
            shouldCelebrateCrack({
                previousStatus: null,
                status: 'COMPLETED',
                noWinner: false,
                winnerSlotIndex: 2
            })
        ).toBe(false);
        expect(
            shouldCelebrateCrack({
                previousStatus: 'COMPLETED',
                status: 'COMPLETED',
                noWinner: false,
                winnerSlotIndex: 2
            })
        ).toBe(false);
    });

    it('is false for no-winner completions', () => {
        expect(
            shouldCelebrateCrack({
                previousStatus: 'ACTIVE',
                status: 'COMPLETED',
                noWinner: true,
                winnerSlotIndex: null
            })
        ).toBe(false);
    });
});
