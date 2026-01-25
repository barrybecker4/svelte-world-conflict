/**
 * Property definitions for Galactopoly
 * 28 planets organized into 8 solar systems (color groups)
 */
import type { Property, PropertyColor } from '$lib/game/entities/gameTypes';
import { generatePlanetName } from '$lib/game/entities/PlanetNameGenerator';

/**
 * Get completed set value for a property color
 */
function getCompletedSetValueForColor(color: PropertyColor): number {
    const values: Record<PropertyColor, number> = {
        'brown': 400,        // Prime
        'light-blue': 1100,  // Major
        'purple': 1500,      // Minor
        'orange': 2100,      // Proxima
        'red': 2000,         // Centauri
        'yellow': 2400,      // Nova
        'green': 2100,       // Stella
        'blue': 2400         // Astra
    };
    return values[color] || 0;
}

/**
 * Get two-of-three bonus for a property color
 */
function getTwoOfThreeBonusForColor(color: PropertyColor): number {
    const values: Record<PropertyColor, number> = {
        'brown': 0,         // Prime
        'light-blue': 200,   // Major
        'purple': 200,       // Minor
        'orange': 300,       // Proxima
        'red': 300,          // Centauri
        'yellow': 400,       // Nova
        'green': 400,        // Stella
        'blue': 0            // Astra
    };
    return values[color] || 0;
}

export const PROPERTIES: Property[] = [

    // Light Blue System (3 planets)
    {
        id: 1,
        type: 'property',
        name: generatePlanetName('light-blue', 2),
        color: 'light-blue',
        price: 120,
        baseRent: 8,
        rentWithColony: [40, 100, 300, 450],
        rentWithCity: 600,
        houseCost: 50,
        hotelCost: 50,
        mortgageValue: 60,
        position: 1,
        completedSetValue: getCompletedSetValueForColor('light-blue'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('light-blue')
    },
    {
        id: 2,
        type: 'property',
        name: generatePlanetName('light-blue', 0),
        color: 'light-blue',
        price: 100,
        baseRent: 6,
        rentWithColony: [30, 90, 270, 400],
        rentWithCity: 550,
        houseCost: 50,
        hotelCost: 50,
        mortgageValue: 50,
        position: 3,
        completedSetValue: getCompletedSetValueForColor('light-blue'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('light-blue')
    },
    {
        id: 3,
        type: 'property',
        name: generatePlanetName('light-blue', 1),
        color: 'light-blue',
        price: 100,
        baseRent: 6,
        rentWithColony: [30, 90, 270, 400],
        rentWithCity: 550,
        houseCost: 50,
        hotelCost: 50,
        mortgageValue: 50,
        position: 4,
        completedSetValue: getCompletedSetValueForColor('light-blue'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('light-blue')
    },

    // Brown System (2 planets)
    {
        id: 4,
        type: 'property',
        name: generatePlanetName('brown', 0),
        color: 'brown',
        price: 60,
        baseRent: 4,
        rentWithColony: [20, 60, 180, 320],
        rentWithCity: 450,
        houseCost: 50,
        hotelCost: 50,
        mortgageValue: 30,
        position: 7,
        completedSetValue: getCompletedSetValueForColor('brown'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('brown')
    },
    {
        id: 5,
        type: 'property',
        name: generatePlanetName('brown', 1),
        color: 'brown',
        price: 60,
        baseRent: 2,
        rentWithColony: [10, 30, 90, 160],
        rentWithCity: 250,
        houseCost: 50,
        hotelCost: 50,
        mortgageValue: 30,
        position: 9,
        completedSetValue: getCompletedSetValueForColor('brown'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('brown')
    },
    
    // Purple System (3 planets)
    {
        id: 6,
        type: 'property',
        name: generatePlanetName('purple', 0),
        color: 'purple',
        price: 140,
        baseRent: 10,
        rentWithColony: [50, 150, 450, 625],
        rentWithCity: 750,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 70,
        position: 31,
        completedSetValue: getCompletedSetValueForColor('purple'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('purple')
    },
    {
        id: 7,
        type: 'property',
        name: generatePlanetName('purple', 1),
        color: 'purple',
        price: 140,
        baseRent: 10,
        rentWithColony: [50, 150, 450, 625],
        rentWithCity: 750,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 70,
        position: 33,
        completedSetValue: getCompletedSetValueForColor('purple'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('purple')
    },
    {
        id: 8,
        type: 'property',
        name: generatePlanetName('purple', 2),
        color: 'purple',
        price: 160,
        baseRent: 12,
        rentWithColony: [60, 180, 500, 700],
        rentWithCity: 900,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 80,
        position: 34,
        completedSetValue: getCompletedSetValueForColor('purple'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('purple')
    },
    
    // Orange System (3 planets)
    {
        id: 9,
        type: 'property',
        name: generatePlanetName('orange', 0),
        color: 'orange',
        price: 200,
        baseRent: 16,
        rentWithColony: [80, 220, 600, 800],
        rentWithCity: 1000,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 100,
        position: 39,
        completedSetValue: getCompletedSetValueForColor('orange'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('orange')
    },
    {
        id: 10,
        type: 'property',
        name: generatePlanetName('orange', 1),
        color: 'orange',
        price: 180,
        baseRent: 14,
        rentWithColony: [70, 200, 550, 750],
        rentWithCity: 950,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 90,
        position: 37,
        completedSetValue: getCompletedSetValueForColor('orange'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('orange')
    },
    {
        id: 11,
        type: 'property',
        name: generatePlanetName('orange', 2),
        color: 'orange',
        price: 180,
        baseRent: 14,
        rentWithColony: [70, 200, 550, 750],
        rentWithCity: 950,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 90,
        position: 36,
        completedSetValue: getCompletedSetValueForColor('orange'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('orange')
    },
    
    // Red System (3 planets)
    {
        id: 12,
        type: 'property',
        name: generatePlanetName('red', 0),
        color: 'red',
        price: 220,
        baseRent: 18,
        rentWithColony: [90, 250, 700, 875],
        rentWithCity: 1050,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 110,
        position: 21,
        completedSetValue: getCompletedSetValueForColor('red'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('red')
    },
    {
        id: 13,
        type: 'property',
        name: generatePlanetName('red', 1),
        color: 'red',
        price: 220,
        baseRent: 18,
        rentWithColony: [90, 250, 700, 875],
        rentWithCity: 1050,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 110,
        position: 23,
        completedSetValue: getCompletedSetValueForColor('red'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('red')
    },
    {
        id: 14,
        type: 'property',
        name: generatePlanetName('red', 2),
        color: 'red',
        price: 240,
        baseRent: 20,
        rentWithColony: [100, 300, 750, 925],
        rentWithCity: 1100,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 120,
        position: 24,
        completedSetValue: getCompletedSetValueForColor('red'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('red')
    },
    
    // Yellow System (3 planets)
    {
        id: 15,
        type: 'property',
        name: generatePlanetName('yellow', 0),
        color: 'yellow',
        price: 260,
        baseRent: 22,
        rentWithColony: [110, 330, 800, 975],
        rentWithCity: 1150,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 130,
        position: 26,
        completedSetValue: getCompletedSetValueForColor('yellow'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('yellow')
    },
    {
        id: 16,
        type: 'property',
        name: generatePlanetName('yellow', 1),
        color: 'yellow',
        price: 260,
        baseRent: 22,
        rentWithColony: [110, 330, 800, 975],
        rentWithCity: 1150,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 130,
        position: 27,
        completedSetValue: getCompletedSetValueForColor('yellow'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('yellow')
    },
    {
        id: 17,
        type: 'property',
        name: generatePlanetName('yellow', 2),
        color: 'yellow',
        price: 280,
        baseRent: 24,
        rentWithColony: [120, 360, 850, 1025],
        rentWithCity: 1200,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 140,
        position: 29,
        completedSetValue: getCompletedSetValueForColor('yellow'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('yellow')
    },
    
    // Green System (3 planets)
    {
        id: 18,
        type: 'property',
        name: generatePlanetName('green', 0),
        color: 'green',
        price: 300,
        baseRent: 26,
        rentWithColony: [130, 390, 900, 1100],
        rentWithCity: 1275,
        houseCost: 200,
        hotelCost: 200,
        mortgageValue: 150,
        position: 11,
        completedSetValue: getCompletedSetValueForColor('green'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('green')
    },
    {
        id: 19,
        type: 'property',
        name: generatePlanetName('green', 1),
        color: 'green',
        price: 300,
        baseRent: 26,
        rentWithColony: [130, 390, 900, 1100],
        rentWithCity: 1275,
        houseCost: 200,
        hotelCost: 200,
        mortgageValue: 150,
        position: 12,
        completedSetValue: getCompletedSetValueForColor('green'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('green')
    },
    {
        id: 20,
        type: 'property',
        name: generatePlanetName('green', 2),
        color: 'green',
        price: 320,
        baseRent: 28,
        rentWithColony: [150, 450, 1000, 1200],
        rentWithCity: 1400,
        houseCost: 200,
        hotelCost: 200,
        mortgageValue: 160,
        position: 14,
        completedSetValue: getCompletedSetValueForColor('green'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('green')
    },
    
    // Blue System (2 planets)
    {
        id: 21,
        type: 'property',
        name: generatePlanetName('blue', 0),
        color: 'blue',
        price: 350,
        baseRent: 35,
        rentWithColony: [175, 500, 1100, 1300],
        rentWithCity: 1500,
        houseCost: 200,
        hotelCost: 200,
        mortgageValue: 175,
        position: 17,
        completedSetValue: getCompletedSetValueForColor('blue'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('blue')
    },
    {
        id: 22,
        type: 'property',
        name: generatePlanetName('blue', 1),
        color: 'blue',
        price: 400,
        baseRent: 50,
        rentWithColony: [200, 600, 1400, 1700],
        rentWithCity: 2000,
        houseCost: 200,
        hotelCost: 200,
        mortgageValue: 200,
        position: 19,
        completedSetValue: getCompletedSetValueForColor('blue'),
        twoOfThreeBonus: getTwoOfThreeBonusForColor('blue')
    }
];

export function getPropertyById(id: number): Property | undefined {
    return PROPERTIES.find(p => p.id === id);
}

export function getPropertiesByColor(color: PropertyColor): Property[] {
    return PROPERTIES.filter(p => p.color === color);
}

export function getPropertyAtPosition(position: number): Property | undefined {
    return PROPERTIES.find(p => p.position === position);
}

// Spaceport and utility properties are handled separately in boardLayout.ts
// They are not included in the main PROPERTIES array

