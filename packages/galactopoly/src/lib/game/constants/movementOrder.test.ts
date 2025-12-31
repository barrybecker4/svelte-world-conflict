import { describe, expect, it } from 'vitest';
import {
    MOVEMENT_ORDER,
    physicalToLogical,
    logicalToPhysical,
    moveFromPhysical,
    calculateSpacesBetween,
    wouldPassHyperwarp
} from './movementOrder';
import { GALACTOPOLY_CONSTANTS } from './gameConstants';

describe('movementOrder', () => {
    describe('MOVEMENT_ORDER', () => {
        it('should have exactly BOARD_SIZE elements', () => {
            expect(MOVEMENT_ORDER.length).toBe(GALACTOPOLY_CONSTANTS.BOARD_SIZE);
        });

        it('should contain all positions from 0 to BOARD_SIZE-1', () => {
            const positions = new Set(MOVEMENT_ORDER);
            for (let i = 0; i < GALACTOPOLY_CONSTANTS.BOARD_SIZE; i++) {
                expect(positions.has(i)).toBe(true);
            }
        });

        it('should have Hyperwarp (position 10) at logical position 0', () => {
            expect(MOVEMENT_ORDER[0]).toBe(10);
        });

        it('should have Jail (position 0) at logical position 10', () => {
            expect(MOVEMENT_ORDER[10]).toBe(0);
        });
    });

    describe('physicalToLogical', () => {
        it('should convert Hyperwarp (physical 10) to logical 0', () => {
            expect(physicalToLogical(10)).toBe(0);
        });

        it('should convert Jail (physical 0) to logical 10', () => {
            expect(physicalToLogical(0)).toBe(10);
        });

        it('should convert position 9 to logical 1', () => {
            expect(physicalToLogical(9)).toBe(1);
        });

        it('should convert position 8 to logical 2', () => {
            expect(physicalToLogical(8)).toBe(2);
        });

        it('should convert position 31 to logical 11', () => {
            expect(physicalToLogical(31)).toBe(11);
        });

        it('should convert position 20 to logical 20', () => {
            expect(physicalToLogical(20)).toBe(20);
        });

        it('should handle all valid positions', () => {
            for (let i = 0; i < GALACTOPOLY_CONSTANTS.BOARD_SIZE; i++) {
                const logical = physicalToLogical(i);
                expect(logical).toBeGreaterThanOrEqual(0);
                expect(logical).toBeLessThan(GALACTOPOLY_CONSTANTS.BOARD_SIZE);
            }
        });

        it('should return the input for invalid positions (fallback)', () => {
            // This tests the fallback behavior, though it shouldn't happen in practice
            const invalidPos = 100;
            expect(physicalToLogical(invalidPos)).toBe(invalidPos);
        });
    });

    describe('logicalToPhysical', () => {
        it('should convert logical 0 to Hyperwarp (physical 10)', () => {
            expect(logicalToPhysical(0)).toBe(10);
        });

        it('should convert logical 10 to Jail (physical 0)', () => {
            expect(logicalToPhysical(10)).toBe(0);
        });

        it('should convert logical 1 to physical 9', () => {
            expect(logicalToPhysical(1)).toBe(9);
        });

        it('should convert logical 2 to physical 8', () => {
            expect(logicalToPhysical(2)).toBe(8);
        });

        it('should convert logical 11 to physical 31', () => {
            expect(logicalToPhysical(11)).toBe(31);
        });

        it('should convert logical 20 to physical 20', () => {
            expect(logicalToPhysical(20)).toBe(20);
        });

        it('should handle negative logical positions by wrapping', () => {
            // -1 should wrap to BOARD_SIZE - 1
            const expected = MOVEMENT_ORDER[GALACTOPOLY_CONSTANTS.BOARD_SIZE - 1];
            expect(logicalToPhysical(-1)).toBe(expected);
        });

        it('should handle logical positions >= BOARD_SIZE by wrapping', () => {
            // BOARD_SIZE should wrap to 0
            expect(logicalToPhysical(GALACTOPOLY_CONSTANTS.BOARD_SIZE)).toBe(10); // Logical 0 = Physical 10
            // BOARD_SIZE + 1 should wrap to 1
            expect(logicalToPhysical(GALACTOPOLY_CONSTANTS.BOARD_SIZE + 1)).toBe(9); // Logical 1 = Physical 9
        });

        it('should be inverse of physicalToLogical for all valid positions', () => {
            for (let i = 0; i < GALACTOPOLY_CONSTANTS.BOARD_SIZE; i++) {
                const logical = physicalToLogical(i);
                const physical = logicalToPhysical(logical);
                expect(physical).toBe(i);
            }
        });
    });

    describe('moveFromPhysical', () => {
        it('should move forward from Hyperwarp (10) by 1 space', () => {
            // From Hyperwarp (logical 0), moving 1 space forward goes to logical 1 = physical 9
            expect(moveFromPhysical(10, 1)).toBe(9);
        });

        it('should move forward from position 9 by 1 space', () => {
            // From position 9 (logical 1), moving 1 space forward goes to logical 2 = physical 8
            expect(moveFromPhysical(9, 1)).toBe(8);
        });

        it('should move forward from position 0 (Jail) by 1 space', () => {
            // From Jail (logical 10), moving 1 space forward goes to logical 11 = physical 31
            expect(moveFromPhysical(0, 1)).toBe(31);
        });

        it('should wrap around the board when moving past the end', () => {
            // From logical position 39, moving 1 space wraps to logical 0 = physical 10
            const pos39 = logicalToPhysical(39);
            const result = moveFromPhysical(pos39, 1);
            expect(result).toBe(10); // Hyperwarp
        });

        it('should move multiple spaces correctly', () => {
            // From Hyperwarp (logical 0), moving 5 spaces forward
            expect(moveFromPhysical(10, 5)).toBe(5); // Logical 5 = Physical 5
        });

        it('should handle moving a full board loop', () => {
            const startPos = 10; // Hyperwarp
            const result = moveFromPhysical(startPos, GALACTOPOLY_CONSTANTS.BOARD_SIZE);
            expect(result).toBe(startPos); // Should end up back at start
        });

        it('should handle moving more than a full board loop', () => {
            const startPos = 10; // Hyperwarp
            const result = moveFromPhysical(startPos, GALACTOPOLY_CONSTANTS.BOARD_SIZE + 5);
            // Should be equivalent to moving 5 spaces
            expect(result).toBe(moveFromPhysical(startPos, 5));
        });

        it('should handle negative spaces (backward movement)', () => {
            // From position 9 (logical 1), moving -1 space goes to logical 0 = physical 10
            expect(moveFromPhysical(9, -1)).toBe(10);
        });
    });

    describe('calculateSpacesBetween', () => {
        it('should return 0 for same position', () => {
            expect(calculateSpacesBetween(10, 10)).toBe(0);
            expect(calculateSpacesBetween(0, 0)).toBe(0);
            expect(calculateSpacesBetween(20, 20)).toBe(0);
        });

        it('should calculate spaces between adjacent positions', () => {
            // From Hyperwarp (10, logical 0) to position 9 (logical 1) = 1 space
            expect(calculateSpacesBetween(10, 9)).toBe(1);
            // From position 9 (logical 1) to position 8 (logical 2) = 1 space
            expect(calculateSpacesBetween(9, 8)).toBe(1);
        });

        it('should calculate spaces between Hyperwarp and Jail', () => {
            // From Hyperwarp (10, logical 0) to Jail (0, logical 10) = 10 spaces
            expect(calculateSpacesBetween(10, 0)).toBe(10);
        });

        it('should calculate spaces wrapping around the board', () => {
            // From position 19 (logical 39) to Hyperwarp (10, logical 0) = 1 space (wrapping)
            const pos19 = logicalToPhysical(39);
            expect(calculateSpacesBetween(pos19, 10)).toBe(1);
        });

        it('should calculate spaces for a full board loop', () => {
            // From any position, moving a full loop should be BOARD_SIZE spaces
            expect(calculateSpacesBetween(10, 10)).toBe(0); // Same position
            // But if we're at position 10 and want to go around to position 10 again via movement,
            // that would be BOARD_SIZE spaces. Let's test from position 10 to position 9 and back:
            const pos9 = 9;
            const spacesTo9 = calculateSpacesBetween(10, pos9);
            const spacesBackTo10 = calculateSpacesBetween(pos9, 10);
            expect(spacesTo9 + spacesBackTo10).toBe(GALACTOPOLY_CONSTANTS.BOARD_SIZE);
        });

        it('should return -1 for invalid from position', () => {
            expect(calculateSpacesBetween(-1, 10)).toBe(-1);
            expect(calculateSpacesBetween(GALACTOPOLY_CONSTANTS.BOARD_SIZE, 10)).toBe(-1);
        });

        it('should return -1 for invalid to position', () => {
            expect(calculateSpacesBetween(10, -1)).toBe(-1);
            expect(calculateSpacesBetween(10, GALACTOPOLY_CONSTANTS.BOARD_SIZE)).toBe(-1);
        });

        it('should match moveFromPhysical for forward movement', () => {
            // If we calculate spaces between start and end, and then move that many spaces,
            // we should end up at the end position
            const startPos = 10;
            const endPos = 20;
            const spaces = calculateSpacesBetween(startPos, endPos);
            const movedPos = moveFromPhysical(startPos, spaces);
            expect(movedPos).toBe(endPos);
        });

        it('should handle various position pairs correctly', () => {
            // Physical 30 is at logical 30, Physical 10 (Hyperwarp) is at logical 0
            // From logical 30 to logical 0 going forward: 30 -> 31 -> ... -> 39 -> 0 = 10 spaces
            const testCases = [
                { from: 10, to: 5, expected: 5 }, // Hyperwarp (logical 0) to position 5 (logical 5) = 5 spaces
                { from: 0, to: 10, expected: 30 }, // Jail (logical 10) to Hyperwarp (logical 0) = 30 spaces (wrapping: 10 -> 11 -> ... -> 39 -> 0)
                { from: 20, to: 30, expected: 10 }, // Position 20 (logical 20) to position 30 (logical 30) = 10 spaces
                { from: 30, to: 10, expected: 10 }, // Position 30 (logical 30) to Hyperwarp (logical 0) = 10 spaces (wrapping)
            ];

            for (const testCase of testCases) {
                const result = calculateSpacesBetween(testCase.from, testCase.to);
                expect(result).toBe(testCase.expected);
            }
        });
    });

    describe('wouldPassHyperwarp', () => {
        it('should return true when moving from position 39 past Hyperwarp', () => {
            // From position 39 (logical 39), moving 2 spaces would pass Hyperwarp (logical 0)
            const pos39 = logicalToPhysical(39);
            expect(wouldPassHyperwarp(pos39, 2)).toBe(true);
        });

        it('should return true when moving from position 38 past Hyperwarp', () => {
            // From position 38 (logical 38), moving 3 spaces would pass Hyperwarp
            const pos38 = logicalToPhysical(38);
            expect(wouldPassHyperwarp(pos38, 3)).toBe(true);
        });

        it('should return false when moving from Hyperwarp without wrapping', () => {
            // From Hyperwarp (logical 0), moving 5 spaces doesn't pass Hyperwarp
            expect(wouldPassHyperwarp(10, 5)).toBe(false);
        });

        it('should return false when moving from position 0 (Jail) without wrapping', () => {
            // From Jail (logical 10), moving 5 spaces doesn't pass Hyperwarp
            expect(wouldPassHyperwarp(0, 5)).toBe(false);
        });

        it('should return true when moving exactly to Hyperwarp from the previous position', () => {
            // From position 19 (logical 39), moving 1 space reaches Hyperwarp (logical 0)
            const pos39 = logicalToPhysical(39);
            expect(wouldPassHyperwarp(pos39, 1)).toBe(true);
        });

        it('should return true when moving a full board loop', () => {
            // Moving BOARD_SIZE spaces from any position passes Hyperwarp
            expect(wouldPassHyperwarp(10, GALACTOPOLY_CONSTANTS.BOARD_SIZE)).toBe(true);
            expect(wouldPassHyperwarp(0, GALACTOPOLY_CONSTANTS.BOARD_SIZE)).toBe(true);
            expect(wouldPassHyperwarp(20, GALACTOPOLY_CONSTANTS.BOARD_SIZE)).toBe(true);
        });

        it('should return true when moving more than a full board loop', () => {
            expect(wouldPassHyperwarp(10, GALACTOPOLY_CONSTANTS.BOARD_SIZE + 1)).toBe(true);
        });

        it('should return false for small movements that do not wrap', () => {
            expect(wouldPassHyperwarp(10, 1)).toBe(false);
            expect(wouldPassHyperwarp(10, 10)).toBe(false);
            expect(wouldPassHyperwarp(0, 1)).toBe(false);
            expect(wouldPassHyperwarp(20, 5)).toBe(false);
        });

        it('should handle edge case: moving from position just before Hyperwarp', () => {
            // Position 19 is logical 39, which is just before Hyperwarp (logical 0)
            const pos39 = logicalToPhysical(39);
            expect(wouldPassHyperwarp(pos39, 1)).toBe(true); // Passes Hyperwarp
            expect(wouldPassHyperwarp(pos39, 0)).toBe(false); // No movement
        });
    });

    describe('integration tests', () => {
        it('should maintain consistency across all conversion functions', () => {
            // Test that physical -> logical -> physical round-trips correctly
            for (let physical = 0; physical < GALACTOPOLY_CONSTANTS.BOARD_SIZE; physical++) {
                const logical = physicalToLogical(physical);
                const backToPhysical = logicalToPhysical(logical);
                expect(backToPhysical).toBe(physical);
            }
        });

        it('should correctly calculate movement that passes Hyperwarp', () => {
            // Start at position 39 (logical 39)
            const startPos = logicalToPhysical(39);
            // Move 2 spaces forward
            const endPos = moveFromPhysical(startPos, 2);
            // Should pass Hyperwarp
            expect(wouldPassHyperwarp(startPos, 2)).toBe(true);
            // End position should be logical 1 = physical 9
            expect(endPos).toBe(9);
        });

        it('should correctly calculate spaces for movement that wraps around', () => {
            // From position 39 (logical 39) to position 9 (logical 1) = 2 spaces
            const pos39 = logicalToPhysical(39);
            const pos9 = 9;
            const spaces = calculateSpacesBetween(pos39, pos9);
            expect(spaces).toBe(2);
            
            // Verify by moving that many spaces
            const result = moveFromPhysical(pos39, spaces);
            expect(result).toBe(pos9);
        });
    });
});

