/**
 * Property definitions for Galactopoly
 * 28 planets organized into 8 solar systems (color groups)
 */
import type { Property, PropertyColor } from '$lib/game/entities/gameTypes';
import { generatePlanetName } from '$lib/game/entities/PlanetNameGenerator';

export const PROPERTIES: Property[] = [
    // Brown System (2 planets)
    {
        id: 1,
        name: generatePlanetName('brown', 0),
        color: 'brown',
        price: 60,
        baseRent: 2,
        rentWithColony: [10, 30, 90, 160],
        rentWithCity: 250,
        houseCost: 50,
        hotelCost: 50,
        mortgageValue: 30,
        position: 1
    },
    {
        id: 2,
        name: generatePlanetName('brown', 1),
        color: 'brown',
        price: 60,
        baseRent: 4,
        rentWithColony: [20, 60, 180, 320],
        rentWithCity: 450,
        houseCost: 50,
        hotelCost: 50,
        mortgageValue: 30,
        position: 3
    },
    
    // Light Blue System (3 planets)
    {
        id: 3,
        name: generatePlanetName('light-blue', 0),
        color: 'light-blue',
        price: 100,
        baseRent: 6,
        rentWithColony: [30, 90, 270, 400],
        rentWithCity: 550,
        houseCost: 50,
        hotelCost: 50,
        mortgageValue: 50,
        position: 6
    },
    {
        id: 4,
        name: generatePlanetName('light-blue', 1),
        color: 'light-blue',
        price: 100,
        baseRent: 6,
        rentWithColony: [30, 90, 270, 400],
        rentWithCity: 550,
        houseCost: 50,
        hotelCost: 50,
        mortgageValue: 50,
        position: 8
    },
    {
        id: 5,
        name: generatePlanetName('light-blue', 2),
        color: 'light-blue',
        price: 120,
        baseRent: 8,
        rentWithColony: [40, 100, 300, 450],
        rentWithCity: 600,
        houseCost: 50,
        hotelCost: 50,
        mortgageValue: 60,
        position: 9
    },
    
    // Purple System (3 planets)
    {
        id: 6,
        name: generatePlanetName('purple', 0),
        color: 'purple',
        price: 140,
        baseRent: 10,
        rentWithColony: [50, 150, 450, 625],
        rentWithCity: 750,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 70,
        position: 11
    },
    {
        id: 7,
        name: generatePlanetName('purple', 1),
        color: 'purple',
        price: 140,
        baseRent: 10,
        rentWithColony: [50, 150, 450, 625],
        rentWithCity: 750,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 70,
        position: 13
    },
    {
        id: 8,
        name: generatePlanetName('purple', 2),
        color: 'purple',
        price: 160,
        baseRent: 12,
        rentWithColony: [60, 180, 500, 700],
        rentWithCity: 900,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 80,
        position: 14
    },
    
    // Orange System (3 planets)
    {
        id: 9,
        name: generatePlanetName('orange', 0),
        color: 'orange',
        price: 180,
        baseRent: 14,
        rentWithColony: [70, 200, 550, 750],
        rentWithCity: 950,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 90,
        position: 16
    },
    {
        id: 10,
        name: generatePlanetName('orange', 1),
        color: 'orange',
        price: 180,
        baseRent: 14,
        rentWithColony: [70, 200, 550, 750],
        rentWithCity: 950,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 90,
        position: 18
    },
    {
        id: 11,
        name: generatePlanetName('orange', 2),
        color: 'orange',
        price: 200,
        baseRent: 16,
        rentWithColony: [80, 220, 600, 800],
        rentWithCity: 1000,
        houseCost: 100,
        hotelCost: 100,
        mortgageValue: 100,
        position: 19
    },
    
    // Red System (3 planets)
    {
        id: 12,
        name: generatePlanetName('red', 0),
        color: 'red',
        price: 220,
        baseRent: 18,
        rentWithColony: [90, 250, 700, 875],
        rentWithCity: 1050,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 110,
        position: 21
    },
    {
        id: 13,
        name: generatePlanetName('red', 1),
        color: 'red',
        price: 220,
        baseRent: 18,
        rentWithColony: [90, 250, 700, 875],
        rentWithCity: 1050,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 110,
        position: 23
    },
    {
        id: 14,
        name: generatePlanetName('red', 2),
        color: 'red',
        price: 240,
        baseRent: 20,
        rentWithColony: [100, 300, 750, 925],
        rentWithCity: 1100,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 120,
        position: 24
    },
    
    // Yellow System (3 planets)
    {
        id: 15,
        name: generatePlanetName('yellow', 0),
        color: 'yellow',
        price: 260,
        baseRent: 22,
        rentWithColony: [110, 330, 800, 975],
        rentWithCity: 1150,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 130,
        position: 26
    },
    {
        id: 16,
        name: generatePlanetName('yellow', 1),
        color: 'yellow',
        price: 260,
        baseRent: 22,
        rentWithColony: [110, 330, 800, 975],
        rentWithCity: 1150,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 130,
        position: 27
    },
    {
        id: 17,
        name: generatePlanetName('yellow', 2),
        color: 'yellow',
        price: 280,
        baseRent: 24,
        rentWithColony: [120, 360, 850, 1025],
        rentWithCity: 1200,
        houseCost: 150,
        hotelCost: 150,
        mortgageValue: 140,
        position: 29
    },
    
    // Green System (3 planets)
    {
        id: 18,
        name: generatePlanetName('green', 0),
        color: 'green',
        price: 300,
        baseRent: 26,
        rentWithColony: [130, 390, 900, 1100],
        rentWithCity: 1275,
        houseCost: 200,
        hotelCost: 200,
        mortgageValue: 150,
        position: 31
    },
    {
        id: 19,
        name: generatePlanetName('green', 1),
        color: 'green',
        price: 300,
        baseRent: 26,
        rentWithColony: [130, 390, 900, 1100],
        rentWithCity: 1275,
        houseCost: 200,
        hotelCost: 200,
        mortgageValue: 150,
        position: 32
    },
    {
        id: 20,
        name: generatePlanetName('green', 2),
        color: 'green',
        price: 320,
        baseRent: 28,
        rentWithColony: [150, 450, 1000, 1200],
        rentWithCity: 1400,
        houseCost: 200,
        hotelCost: 200,
        mortgageValue: 160,
        position: 34
    },
    
    // Blue System (2 planets)
    {
        id: 21,
        name: generatePlanetName('blue', 0),
        color: 'blue',
        price: 350,
        baseRent: 35,
        rentWithColony: [175, 500, 1100, 1300],
        rentWithCity: 1500,
        houseCost: 200,
        hotelCost: 200,
        mortgageValue: 175,
        position: 37
    },
    {
        id: 22,
        name: generatePlanetName('blue', 1),
        color: 'blue',
        price: 400,
        baseRent: 50,
        rentWithColony: [200, 600, 1400, 1700],
        rentWithCity: 2000,
        houseCost: 200,
        hotelCost: 200,
        mortgageValue: 200,
        position: 39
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

