/**
 * Board layout for Galactopoly
 * 40 spaces total: 28 properties + 4 spaceports + 2 utilities + 6 special spaces
 *
 * Corner positions (clockwise from bottom right):
 * - Position 10 (bottom right): Hyperwarp (Go) - starting position
 * - Position 0 (bottom left): Interstellar Prison (Jail)
 * - Position 20 (top left): Lottery
 * - Position 30 (top right): Go to Interstellar Prison
 *
 * Movement is clockwise: 10 → 11 → 12 → ... → 39 → 0 → 1 → ... → 9 → 10
 */
import type { BoardSpace, BoardSpaceType, SpacePort, Utility } from '#lib/game/entities/gameTypes.js';
import { PROPERTIES } from './properties';
import { calculateSpacesBetween } from './movementOrder';
import { GALACTOPOLY_CONSTANTS } from './gameConstants';

// Spaceport properties (not in main properties array, handled separately)
export const SPACEPORT_PROPERTIES: SpacePort[] = [
    {
        id: 23,
        type: 'spaceport',
        name: 'Alpha Spaceport',
        price: 200,
        rent: [25, 50, 100, 200],
        mortgageValue: 100,
        position: 5,
        completedSetValue: 600,
        twoOfThreeBonus: 200
    },
    {
        id: 28,
        type: 'spaceport',
        name: 'Delta Spaceport',
        price: 200,
        rent: [25, 50, 100, 200],
        mortgageValue: 100,
        position: 15,
        completedSetValue: 600,
        twoOfThreeBonus: 200
    },
    {
        id: 26,
        type: 'spaceport',
        name: 'Gamma Spaceport',
        price: 200,
        rent: [25, 50, 100, 200],
        mortgageValue: 100,
        position: 25,
        completedSetValue: 600,
        twoOfThreeBonus: 200
    },
    {
        id: 24,
        type: 'spaceport',
        name: 'Beta Spaceport',
        price: 200,
        rent: [25, 50, 100, 200],
        mortgageValue: 100,
        position: 35,
        completedSetValue: 600,
        twoOfThreeBonus: 200
    }
];

// Utility properties
export const UTILITY_PROPERTIES: Utility[] = [
    {
        id: 25,
        type: 'utility',
        name: 'Fusion Power Company',
        price: 150,
        mortgageValue: 75,
        position: 32,
        completedSetValue: 200,
        twoOfThreeBonus: 0
    },
    {
        id: 27,
        type: 'utility',
        name: 'Waste Disposal',
        price: 150,
        mortgageValue: 75,
        position: 28,
        completedSetValue: 200,
        twoOfThreeBonus: 0
    }
];

export const BOARD_LAYOUT: BoardSpace[] = [
    // bottom left corner
    { position: 0, type: 'interstellar-prison', name: 'Interstellar Prison' },

    // Position 1: Property (Light Blue)
    PROPERTIES.find(p => p.id === 1)!,

    // Position 2: Random Events
    { position: 2, type: 'random-events', name: 'Random Events' },

    // Position 3: Property (Light Blue)
    PROPERTIES.find(p => p.id === 2)!,

    // Position 4: Property (Light Blue)
    PROPERTIES.find(p => p.id === 3)!,

    // Position 5: Spaceport 1
    SPACEPORT_PROPERTIES.find(sp => sp.id === 23)!,

    // Position 6: Wealth Tax
    { position: 6, type: 'wealth-tax', name: 'Wealth Tax' },

    // Position 7: Property (Brown)
    PROPERTIES.find(p => p.id === 4)!,

    // Position 8: Social Admin
    { position: 8, type: 'social-admin', name: 'Social Admin' },

    // Position 9: Property (Brown)
    PROPERTIES.find(p => p.id === 5)!,

    // Position 10: Hyperwarp (Go) - bottom right corner
    { position: 10, type: 'hyperwarp', name: 'Hyperwarp' },

    // Position 11: Property (Green)
    PROPERTIES.find(p => p.id === 18)!,

    // Position 12: Property (Green)
    PROPERTIES.find(p => p.id === 19)!,

    // Position 13: Social Admin
    { position: 13, type: 'social-admin', name: 'Social Admin' },

    // Position 14: Property (Green)
    PROPERTIES.find(p => p.id === 20)!,

    // Position 15: Spaceport 2
    SPACEPORT_PROPERTIES.find(sp => sp.id === 28)!,

    // Position 16: Random Events
    { position: 16, type: 'random-events', name: 'Random Events' },

    // Position 17: Property (Blue)
    PROPERTIES.find(p => p.id === 21)!,

    // Position 18: Luxury Tax
    { position: 18, type: 'luxury-tax', name: 'Luxury Tax' },

    // Position 19: Property (Blue)
    PROPERTIES.find(p => p.id === 22)!,

    // Position 20: Lottery - top left corner
    { position: 20, type: 'lottery', name: 'Lottery' },

    // Position 21: Property (Red)
    PROPERTIES.find(p => p.id === 12)!,

    // Position 22: Random Events
    { position: 22, type: 'random-events', name: 'Random Events' },

    // Position 23: Property (Red)
    PROPERTIES.find(p => p.id === 13)!,

    // Position 24: Property (Red)
    PROPERTIES.find(p => p.id === 14)!,

    // Position 25: Spaceport 3
    SPACEPORT_PROPERTIES.find(sp => sp.id === 26)!,

    // Position 26: Property (Yellow)
    PROPERTIES.find(p => p.id === 15)!,

    // Position 27: Property (Yellow)
    PROPERTIES.find(p => p.id === 16)!,

    // Position 28: Utility - Waste Disposal
    UTILITY_PROPERTIES.find(u => u.id === 27)!,

    // Position 29: Property (Yellow)
    PROPERTIES.find(p => p.id === 17)!,

    // Position 30: Go to Interstellar Prison - top right corner
    { position: 30, type: 'go-to-prison', name: 'Go to Interstellar Prison' },

    // Position 31: Property (Purple)
    PROPERTIES.find(p => p.id === 6)!,

    // Position 32: Fusion Power
    UTILITY_PROPERTIES.find(u => u.id === 25)!,

    // Position 33: Property (Purple)
    PROPERTIES.find(p => p.id === 7)!,

    // Position 34: Property (Purple)
    PROPERTIES.find(p => p.id === 8)!,

    // Position 35: Spaceport 4
    SPACEPORT_PROPERTIES.find(sp => sp.id === 24)!,

    // Position 36: Property (Orange)
    PROPERTIES.find(p => p.id === 11)!,

    // Position 37: Property (Orange)
    PROPERTIES.find(p => p.id === 10)!,

    // Position 38: Social Admin
    { position: 38, type: 'social-admin', name: 'Social Admin' },

    // Position 39: Property (Orange)
    PROPERTIES.find(p => p.id === 9)!
];

export function getBoardSpaceAtPosition(position: number): BoardSpace | undefined {
    return BOARD_LAYOUT.find(space => space.position === position);
}

export function getSpaceTypeAtPosition(position: number): BoardSpaceType | undefined {
    return getBoardSpaceAtPosition(position)?.type;
}

/**
 * From currentPos, advance clockwise (movement order) and return the nearest position in the given list.
 * If currently on one of the positions, returns the next one (go around the board).
 */
export function getNearestPositionForward(currentPos: number, positions: number[]): number {
    const boardSize = GALACTOPOLY_CONSTANTS.BOARD_SIZE;
    let minDist = boardSize + 1;
    let nearest = positions[0];
    for (const p of positions) {
        let d = calculateSpacesBetween(currentPos, p);
        if (d < 0) continue;
        if (d === 0) d = boardSize;
        if (d < minDist) {
            minDist = d;
            nearest = p;
        }
    }
    return nearest;
}

export function getNearestUtilityPosition(currentPos: number): number {
    const utilityPositions = UTILITY_PROPERTIES.map(u => u.position);
    return getNearestPositionForward(currentPos, utilityPositions);
}

export function getNearestSpaceportPosition(currentPos: number): number {
    const spaceportPositions = SPACEPORT_PROPERTIES.map(sp => sp.position);
    return getNearestPositionForward(currentPos, spaceportPositions);
}
