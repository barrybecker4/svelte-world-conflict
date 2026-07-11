import { describe, expect, it } from 'vitest';
import { canRollAgainThisTurn, shouldShowRollDiceButton } from '../rollTurnActions';

describe('rollTurnActions', () => {
    describe('canRollAgainThisTurn', () => {
        it('is false at start of turn', () => {
            expect(
                canRollAgainThisTurn({
                    hasRolled: false,
                    doublesCount: 0,
                    lastDiceRoll: undefined
                })
            ).toBe(false);
        });

        it('is true after first or second doubles', () => {
            expect(
                canRollAgainThisTurn({
                    hasRolled: true,
                    doublesCount: 1,
                    lastDiceRoll: { isDoubles: true, die1: 4, die2: 4 }
                })
            ).toBe(true);
            expect(
                canRollAgainThisTurn({
                    hasRolled: true,
                    doublesCount: 2,
                    lastDiceRoll: { isDoubles: true, die1: 3, die2: 3 }
                })
            ).toBe(true);
        });

        it('is false after a non-doubles roll', () => {
            expect(
                canRollAgainThisTurn({
                    hasRolled: true,
                    doublesCount: 0,
                    lastDiceRoll: { isDoubles: false, die1: 2, die2: 5 }
                })
            ).toBe(false);
        });
    });

    describe('shouldShowRollDiceButton', () => {
        it('shows before any roll', () => {
            expect(
                shouldShowRollDiceButton({
                    hasRolled: false,
                    doublesCount: 0
                })
            ).toBe(true);
        });

        it('hides after a finished non-doubles roll', () => {
            expect(
                shouldShowRollDiceButton({
                    hasRolled: true,
                    doublesCount: 0,
                    lastDiceRoll: { isDoubles: false, die1: 1, die2: 2 }
                })
            ).toBe(false);
        });

        it('shows after doubles so the player can roll again', () => {
            expect(
                shouldShowRollDiceButton({
                    hasRolled: true,
                    doublesCount: 1,
                    lastDiceRoll: { isDoubles: true, die1: 6, die2: 6 }
                })
            ).toBe(true);
        });
    });
});
