/**
 * Board layout for Galactopoly
 * 40 spaces total: 28 properties + 4 spaceports + 2 utilities + 6 special spaces
 * 
 * Corner positions (clockwise from bottom right):
 * - Position 10 (bottom right): Hyperwarp (Go)
 * - Position 0 (bottom left): Interstellar Prison (Jail)
 * - Position 20 (top left): Lottery
 * - Position 30 (top right): Go to Interstellar Prison
 */
import type { BoardSpace, BoardSpaceType } from '$lib/game/entities/gameTypes';
import { GALACTOPOLY_CONSTANTS } from './gameConstants';
import { PROPERTIES } from './properties';

export const BOARD_LAYOUT: BoardSpace[] = [
    // Position 0: Interstellar Prison (Jail) - bottom left corner
    { position: 0, type: 'interstellar-prison', name: 'Interstellar Prison' },
    
    // Position 1: Property (Light Blue)
    { position: 1, type: 'property', name: PROPERTIES.find(p => p.id === 1)?.name || '', propertyId: 1 },
    
    // Position 2: Random Events
    { position: 2, type: 'random-events', name: 'Random Events' },
    
    // Position 3: Property (Light Blue)
    { position: 3, type: 'property', name: PROPERTIES.find(p => p.id === 2)?.name || '', propertyId: 2 },
    
    // Position 4: Property (Light Blue)
    { position: 4, type: 'property', name: PROPERTIES.find(p => p.id === 3)?.name || '', propertyId: 3 },
    
    // Position 5: Spaceport 1
    { position: 5, type: 'spaceport', name: 'Alpha Spaceport', propertyId: 23 },

    // Position 6: Income Tax
    { position: 6, type: 'wealth-tax', name: 'Income Tax' },

    // Position 7: Property (Brown)
    { position: 7, type: 'property', name: PROPERTIES.find(p => p.id === 4)?.name || '', propertyId: 4 },
    
    // Position 8: Social Administration
    { position: 8, type: 'social-admin', name: 'Social Administration' },
    
    // Position 9: Property (Brown)
    { position: 9, type: 'property', name: PROPERTIES.find(p => p.id === 5)?.name || '', propertyId: 5 },
    
    // Position 10: Hyperwarp (Go) - bottom right corner
    { position: 10, type: 'hyperwarp', name: 'Hyperwarp' },
    
    // Position 11: Property (Green)
    { position: 11, type: 'property', name: PROPERTIES.find(p => p.id === 18)?.name || '', propertyId: 18 },

    // Position 12: Property (Green)
    { position: 12, type: 'property', name: PROPERTIES.find(p => p.id === 19)?.name || '', propertyId: 19 },
    
    // Position 13: Social Administration
    { position: 13, type: 'social-admin', name: 'Social Administration' },
    
    // Position 14: Property (Green) 
    { position: 14, type: 'property', name: PROPERTIES.find(p => p.id === 20)?.name || '', propertyId: 20 },

    // Position 15: Spaceport 2
    { position: 15, type: 'spaceport', name: 'Beta Spaceport', propertyId: 24 },

    // Position 16: Random Events
    { position: 16, type: 'random-events', name: 'Random Events' },

    // Position 17: Property (Blue) 
    { position: 17, type: 'property', name: PROPERTIES.find(p => p.id === 21)?.name || 'Azure', propertyId: 21 },
    
    // Position 18: Luxury Tax
    { position: 18, type: 'luxury-tax', name: 'Luxury Tax' },

    // Position 19: Property (Blue) - 
    { position: 19, type: 'property', name: PROPERTIES.find(p => p.id === 22)?.name || 'Cobalt', propertyId: 22 },
    
    // Position 20: Lottery - top left corner
    { position: 20, type: 'lottery', name: 'Lottery' },
    
    // Position 21: Property (Red)
    { position: 21, type: 'property', name: PROPERTIES.find(p => p.id === 12)?.name || 'Crimson', propertyId: 12 },
    
    // Position 22: Random Events
    { position: 22, type: 'random-events', name: 'Random Events' },
    
    // Position 23: Property (Red)
    { position: 23, type: 'property', name: PROPERTIES.find(p => p.id === 13)?.name || 'Scarlet', propertyId: 13 },
    
    // Position 24: Property (Red)
    { position: 24, type: 'property', name: PROPERTIES.find(p => p.id === 14)?.name || 'Ruby', propertyId: 14 },
    
    // Position 25: Spaceport 3
    { position: 25, type: 'spaceport', name: 'Gamma Spaceport', propertyId: 26 },
    
    // Position 26: Property (Yellow)
    { position: 26, type: 'property', name: PROPERTIES.find(p => p.id === 15)?.name || 'Aurelia', propertyId: 15 },
    
    // Position 27: Property (Yellow)
    { position: 27, type: 'property', name: PROPERTIES.find(p => p.id === 16)?.name || '', propertyId: 16 },
    
    // Position 28: Utility - Waste Disposal
    { position: 28, type: 'utility', name: 'Waste Disposal', propertyId: 27 },
    
    // Position 29: Property (Yellow)
    { position: 29, type: 'property', name: PROPERTIES.find(p => p.id === 17)?.name || '', propertyId: 17 },
    
    // Position 30: Go to Interstellar Prison - top right corner
    { position: 30, type: 'go-to-prison', name: 'Go to Interstellar Prison' },
    
    // Position 31: Property (Purple) - swapped from right side, purples at bottom
    { position: 31, type: 'property', name: PROPERTIES.find(p => p.id === 6)?.name || '', propertyId: 6 },

    // Position 32: Fusion Power
    { position: 32, type: 'utility', name: 'Fusion Power', propertyId: 25 },
    
    // Position 33: Property (Purple) - swapped from right side, purples at bottom
    { position: 33, type: 'property', name: PROPERTIES.find(p => p.id === 7)?.name || '', propertyId: 7 },

    // Position 34: Property (Purple) - swapped from right side, purples at bottom
    { position: 34, type: 'property', name: PROPERTIES.find(p => p.id === 8)?.name || '', propertyId: 8 },

    // Position 35: Spaceport 4
    { position: 35, type: 'spaceport', name: 'Delta Spaceport', propertyId: 28 },
    
    // Position 36: Property (Orange) - grouped at top left
    { position: 36, type: 'property', name: PROPERTIES.find(p => p.id === 11)?.name || 'Mandarin', propertyId: 11 },
    
    // Position 37: Property (Orange) - grouped at top left
    { position: 37, type: 'property', name: PROPERTIES.find(p => p.id === 10)?.name || 'Tangerine', propertyId: 10 },
    
    // Position 38: Social Administration
    { position: 38, type: 'social-admin', name: 'Social Administration' },
    
    // Position 39: Property (Orange) - grouped at top left
    { position: 39, type: 'property', name: PROPERTIES.find(p => p.id === 9)?.name || 'Citrus', propertyId: 9 }
];

// Spaceport properties (not in main properties array, handled separately)
export const SPACEPORT_PROPERTIES = [
    { id: 23, name: 'Alpha Spaceport', price: 200, rent: [25, 50, 100, 200], mortgageValue: 100, position: 5 },
    { id: 24, name: 'Beta Spaceport', price: 200, rent: [25, 50, 100, 200], mortgageValue: 100, position: 15 },
    { id: 26, name: 'Gamma Spaceport', price: 200, rent: [25, 50, 100, 200], mortgageValue: 100, position: 25 },
    { id: 28, name: 'Delta Spaceport', price: 200, rent: [25, 50, 100, 200], mortgageValue: 100, position: 35 }
];

// Utility properties
export const UTILITY_PROPERTIES = [
    { id: 25, name: 'Fusion Power Company', price: 150, mortgageValue: 75, position: 12 },
    { id: 27, name: 'Waste Disposal', price: 150, mortgageValue: 75, position: 28 }
];

export function getBoardSpaceAtPosition(position: number): BoardSpace | undefined {
    return BOARD_LAYOUT.find(space => space.position === position);
}

export function getSpaceTypeAtPosition(position: number): BoardSpaceType | undefined {
    return getBoardSpaceAtPosition(position)?.type;
}
