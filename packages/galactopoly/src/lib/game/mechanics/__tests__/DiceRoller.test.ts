import { describe, it, expect, beforeEach } from 'vitest';
import { DiceRoller } from '../DiceRoller';
import { createTestGameState } from './testHelpers';
import { GALACTOPOLY_CONSTANTS } from '../../constants/gameConstants';

describe('DiceRoller', () => {
    let state: ReturnType<typeof createTestGameState>;

    beforeEach(() => {
        state = createTestGameState({ seed: 'dice-test' });
    });

    describe('roll', () => {
        it('should roll two dice with values between 1 and 6', () => {
            const roll = DiceRoller.roll(state);

            expect(roll.die1).toBeGreaterThanOrEqual(1);
            expect(roll.die1).toBeLessThanOrEqual(GALACTOPOLY_CONSTANTS.DICE_SIDES);
            expect(roll.die2).toBeGreaterThanOrEqual(1);
            expect(roll.die2).toBeLessThanOrEqual(GALACTOPOLY_CONSTANTS.DICE_SIDES);
        });

        it('should calculate total correctly', () => {
            const roll = DiceRoller.roll(state);

            expect(roll.total).toBe(roll.die1 + roll.die2);
        });

        it('should detect doubles correctly', () => {
            // With a fixed seed, we can test deterministic behavior
            // But for general testing, we'll check the logic
            const roll = DiceRoller.roll(state);

            expect(roll.isDoubles).toBe(roll.die1 === roll.die2);
        });

        it('should use RNG from game state', () => {
            const state1 = createTestGameState({ seed: 'seed1' });
            const state2 = createTestGameState({ seed: 'seed2' });

            // Different seeds should produce different results (with high probability)
            const roll1 = DiceRoller.roll(state1);
            const roll2 = DiceRoller.roll(state2);

            // At least one die should be different (very likely with different seeds)
            const different = roll1.die1 !== roll2.die1 || roll1.die2 !== roll2.die2;
            // This test might occasionally fail, but it's very unlikely
            expect(different || roll1.total !== roll2.total).toBe(true);
        });

        it('should produce consistent results with same seed', () => {
            const state1 = createTestGameState({ seed: 'consistent-seed' });
            const state2 = createTestGameState({ seed: 'consistent-seed' });

            const roll1 = DiceRoller.roll(state1);
            const roll2 = DiceRoller.roll(state2);

            expect(roll1.die1).toBe(roll2.die1);
            expect(roll1.die2).toBe(roll2.die2);
            expect(roll1.total).toBe(roll2.total);
            expect(roll1.isDoubles).toBe(roll2.isDoubles);
        });
    });

    describe('resolve', () => {
        it('returns a fresh roll when no authoritative dice are provided', () => {
            const roll = DiceRoller.resolve(state);
            expect(roll.total).toBe(roll.die1 + roll.die2);
            expect(roll.isDoubles).toBe(roll.die1 === roll.die2);
        });

        it('returns authoritative dice and still advances RNG', () => {
            const before = state.rng.getState();
            const roll = DiceRoller.resolve(state, {
                die1: 2,
                die2: 2,
                total: 4,
                isDoubles: true
            });
            const after = state.rng.getState();

            expect(roll).toEqual({ die1: 2, die2: 2, total: 4, isDoubles: true });
            expect(after).not.toEqual(before);
        });
    });

    describe('checkTripleDoubles', () => {
        it('should increment doubles count when doubles are rolled', () => {
            // Mock a doubles roll by setting the state
            state.state.doublesCount = 0;

            const shouldGoToJail = DiceRoller.checkTripleDoubles(state, true);

            expect(state.state.doublesCount).toBe(1);
            expect(shouldGoToJail).toBe(false);
        });

        it('should reset doubles count when non-doubles are rolled', () => {
            state.state.doublesCount = 2;

            const shouldGoToJail = DiceRoller.checkTripleDoubles(state, false);

            expect(state.state.doublesCount).toBe(0);
            expect(shouldGoToJail).toBe(false);
        });

        it('should send player to jail on third consecutive doubles', () => {
            state.state.doublesCount = 2;

            const shouldGoToJail = DiceRoller.checkTripleDoubles(state, true);

            expect(state.state.doublesCount).toBe(0); // Reset after jail
            expect(shouldGoToJail).toBe(true);
        });

        it('should handle exactly 3 doubles', () => {
            state.state.doublesCount = 2;

            const shouldGoToJail = DiceRoller.checkTripleDoubles(state, true);

            expect(shouldGoToJail).toBe(true);
        });

        it('should not send to jail on first doubles', () => {
            state.state.doublesCount = 0;

            const shouldGoToJail = DiceRoller.checkTripleDoubles(state, true);

            expect(shouldGoToJail).toBe(false);
            expect(state.state.doublesCount).toBe(1);
        });

        it('should not send to jail on second doubles', () => {
            state.state.doublesCount = 1;

            const shouldGoToJail = DiceRoller.checkTripleDoubles(state, true);

            expect(shouldGoToJail).toBe(false);
            expect(state.state.doublesCount).toBe(2);
        });

        it('should reset count after sending to jail', () => {
            state.state.doublesCount = 2;

            DiceRoller.checkTripleDoubles(state, true);

            // Next doubles should start from 0
            const shouldGoToJail = DiceRoller.checkTripleDoubles(state, true);
            expect(shouldGoToJail).toBe(false);
            expect(state.state.doublesCount).toBe(1);
        });
    });
});
