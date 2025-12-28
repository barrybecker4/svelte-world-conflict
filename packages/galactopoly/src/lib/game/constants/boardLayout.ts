/**
 * Board layout for Galactopoly
 * 40 spaces total: 28 properties + 4 spaceports + 2 utilities + 6 special spaces
 */
import type { BoardSpace, BoardSpaceType } from '$lib/game/entities/gameTypes';
import { GALACTOPOLY_CONSTANTS } from './gameConstants';

export const BOARD_LAYOUT: BoardSpace[] = [
    // Position 0: Hyperwarp (Go)
    { position: 0, type: 'hyperwarp', name: 'Hyperwarp' },
    
    // Position 1: Property (Brown)
    { position: 1, type: 'property', name: 'Aridus Prime', propertyId: 1 },
    
    // Position 2: Social Administration
    { position: 2, type: 'social-admin', name: 'Social Administration' },
    
    // Position 3: Property (Brown)
    { position: 3, type: 'property', name: 'Desertia', propertyId: 2 },
    
    // Position 4: Income Tax (not in traditional Monopoly, but we'll use Lottery for this)
    { position: 4, type: 'lottery', name: 'Lottery' },
    
    // Position 5: Spaceport 1
    { position: 5, type: 'spaceport', name: 'Alpha Spaceport', propertyId: 23 },
    
    // Position 6: Property (Light Blue)
    { position: 6, type: 'property', name: 'Aquaria', propertyId: 3 },
    
    // Position 7: Random Events
    { position: 7, type: 'random-events', name: 'Random Events' },
    
    // Position 8: Property (Light Blue)
    { position: 8, type: 'property', name: 'Oceanus', propertyId: 4 },
    
    // Position 9: Property (Light Blue)
    { position: 9, type: 'property', name: 'Marinus', propertyId: 5 },
    
    // Position 10: Interstellar Prison (Jail)
    { position: 10, type: 'interstellar-prison', name: 'Interstellar Prison' },
    
    // Position 11: Property (Purple)
    { position: 11, type: 'property', name: 'Violeta', propertyId: 6 },
    
    // Position 12: Utility - Fusion Power
    { position: 12, type: 'utility', name: 'Fusion Power Company', propertyId: 25 },
    
    // Position 13: Property (Purple)
    { position: 13, type: 'property', name: 'Lavendus', propertyId: 7 },
    
    // Position 14: Property (Purple)
    { position: 14, type: 'property', name: 'Indigo', propertyId: 8 },
    
    // Position 15: Spaceport 2
    { position: 15, type: 'spaceport', name: 'Beta Spaceport', propertyId: 24 },
    
    // Position 16: Property (Orange)
    { position: 16, type: 'property', name: 'Citrus', propertyId: 9 },
    
    // Position 17: Social Administration
    { position: 17, type: 'social-admin', name: 'Social Administration' },
    
    // Position 18: Property (Orange)
    { position: 18, type: 'property', name: 'Tangerine', propertyId: 10 },
    
    // Position 19: Property (Orange)
    { position: 19, type: 'property', name: 'Mandarin', propertyId: 11 },
    
    // Position 20: Lottery (Free Parking)
    { position: 20, type: 'lottery', name: 'Lottery' },
    
    // Position 21: Property (Red)
    { position: 21, type: 'property', name: 'Crimson', propertyId: 12 },
    
    // Position 22: Random Events
    { position: 22, type: 'random-events', name: 'Random Events' },
    
    // Position 23: Property (Red)
    { position: 23, type: 'property', name: 'Scarlet', propertyId: 13 },
    
    // Position 24: Property (Red)
    { position: 24, type: 'property', name: 'Ruby', propertyId: 14 },
    
    // Position 25: Spaceport 3
    { position: 25, type: 'spaceport', name: 'Gamma Spaceport', propertyId: 26 },
    
    // Position 26: Property (Yellow)
    { position: 26, type: 'property', name: 'Aurelia', propertyId: 15 },
    
    // Position 27: Property (Yellow)
    { position: 27, type: 'property', name: 'Solara', propertyId: 16 },
    
    // Position 28: Utility - Waste Disposal
    { position: 28, type: 'utility', name: 'Waste Disposal', propertyId: 27 },
    
    // Position 29: Property (Yellow)
    { position: 29, type: 'property', name: 'Helios', propertyId: 17 },
    
    // Position 30: Go to Interstellar Prison
    { position: 30, type: 'go-to-prison', name: 'Go to Interstellar Prison' },
    
    // Position 31: Property (Green)
    { position: 31, type: 'property', name: 'Verdant', propertyId: 18 },
    
    // Position 32: Property (Green)
    { position: 32, type: 'property', name: 'Emerald', propertyId: 19 },
    
    // Position 33: Social Administration
    { position: 33, type: 'social-admin', name: 'Social Administration' },
    
    // Position 34: Property (Green)
    { position: 34, type: 'property', name: 'Jade', propertyId: 20 },
    
    // Position 35: Spaceport 4
    { position: 35, type: 'spaceport', name: 'Delta Spaceport', propertyId: 28 },
    
    // Position 36: Random Events
    { position: 36, type: 'random-events', name: 'Random Events' },
    
    // Position 37: Property (Blue)
    { position: 37, type: 'property', name: 'Azure', propertyId: 21 },
    
    // Position 38: Luxury Tax (we'll use this as another fee space)
    { position: 38, type: 'lottery', name: 'Lottery' },
    
    // Position 39: Property (Blue)
    { position: 39, type: 'property', name: 'Cobalt', propertyId: 22 }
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

