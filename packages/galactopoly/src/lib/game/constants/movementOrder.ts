/**
 * Movement Order for Galactopoly Board
 *
 * Defines the clockwise movement order around the board starting from Hyperwarp (position 10).
 * This array maps logical positions (0-39) to physical board positions.
 *
 * Movement order (clockwise from Hyperwarp):
 * 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 31, 32, 33, 34, 35, 36, 37, 38, 39,
 * 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 11, 12, 13, 14, 15, 16, 17, 18, 19
 */

import { GALACTOPOLY_CONSTANTS } from './gameConstants';

/**
 * Maps logical position (0-39) to physical board position
 * Logical position 0 = Hyperwarp (physical position 10)
 * Logical position 1 = next space clockwise (physical position 9)
 * etc.
 */
export const MOVEMENT_ORDER: number[] = [
    10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 31, 32, 33, 34, 35, 36, 37, 38, 39, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
    11, 12, 13, 14, 15, 16, 17, 18, 19
];

/**
 * Convert physical board position to logical movement position
 * @param physicalPosition The physical position on the board (0-39)
 * @returns The logical position in movement order (0-39), or -1 if not found
 */
export function physicalToLogical(physicalPosition: number): number {
    const index = MOVEMENT_ORDER.indexOf(physicalPosition);
    if (index === -1) {
        // Fallback: if position not found, assume it's already logical (shouldn't happen)
        return physicalPosition;
    }
    return index;
}

/**
 * Convert logical movement position to physical board position
 * @param logicalPosition The logical position in movement order (0-39)
 * @returns The physical position on the board (0-39)
 */
export function logicalToPhysical(logicalPosition: number): number {
    // Ensure logical position is within valid range
    const boardSize = GALACTOPOLY_CONSTANTS.BOARD_SIZE;
    const normalized = ((logicalPosition % boardSize) + boardSize) % boardSize;
    return MOVEMENT_ORDER[normalized];
}

/**
 * Move from a physical position by a number of spaces
 * @param currentPhysicalPosition The current physical position
 * @param spaces The number of spaces to move (positive = clockwise)
 * @returns The new physical position after moving
 */
export function moveFromPhysical(currentPhysicalPosition: number, spaces: number): number {
    const logicalPos = physicalToLogical(currentPhysicalPosition);
    const boardSize = GALACTOPOLY_CONSTANTS.BOARD_SIZE;
    const newLogicalPos = (((logicalPos + spaces) % boardSize) + boardSize) % boardSize;
    return logicalToPhysical(newLogicalPos);
}

/**
 * Calculate the number of spaces between two physical positions
 * Uses movement order logic to correctly handle board wrapping
 * @param fromPhysicalPosition The starting physical position (0-39)
 * @param toPhysicalPosition The destination physical position (0-39)
 * @returns The number of spaces moved (0-39), or -1 if positions are invalid
 */
export function calculateSpacesBetween(fromPhysicalPosition: number, toPhysicalPosition: number): number {
    const boardSize = GALACTOPOLY_CONSTANTS.BOARD_SIZE;

    // Validate positions
    if (
        fromPhysicalPosition < 0 ||
        fromPhysicalPosition >= boardSize ||
        toPhysicalPosition < 0 ||
        toPhysicalPosition >= boardSize
    ) {
        return -1;
    }

    // Convert to logical positions
    const fromLogical = physicalToLogical(fromPhysicalPosition);
    const toLogical = physicalToLogical(toPhysicalPosition);

    // If positions are the same, no movement
    if (fromLogical === toLogical) {
        return 0;
    }

    // Calculate the difference in logical space
    // Handle wrapping: if moving forward, toLogical might be less than fromLogical (wrapped around)
    let spaces = toLogical - fromLogical;
    if (spaces < 0) {
        spaces += boardSize; // Wrap around
    }

    return spaces;
}

/**
 * Check if moving from a physical position by a number of spaces would pass Hyperwarp
 * @param currentPhysicalPosition The current physical position
 * @param spaces The number of spaces to move
 * @returns true if the movement would pass Hyperwarp (position 10)
 */
export function wouldPassHyperwarp(currentPhysicalPosition: number, spaces: number): boolean {
    const logicalPos = physicalToLogical(currentPhysicalPosition);
    const newLogicalPos = logicalPos + spaces;
    // Hyperwarp is at logical position 0 (physical position 10)
    // We pass Hyperwarp if we cross from logical (BOARD_SIZE-1) to 0 or beyond
    return newLogicalPos >= GALACTOPOLY_CONSTANTS.BOARD_SIZE;
}
