/**
 * Random Events Cards (Chance equivalent)
 * Space-themed cards focused on movement and high-stakes opportunities
 */
import type { Card } from '$lib/game/entities/gameTypes';

export const CHANCE_CARDS: Card[] = [
    // Movement cards
    {
        id: 1,
        type: 'random-events',
        title: 'Wormhole Discovery',
        description: 'Advance to Hyperwarp. If you pass Hyperwarp, collect 200 credits.',
        action: { type: 'move', targetSpace: 0, value: 200 }
    },
    {
        id: 2,
        type: 'random-events',
        title: 'Quantum Leap',
        description: 'Advance to the nearest Spaceport. If unowned, you may buy it. If owned, pay owner 10x the dice roll.',
        action: { type: 'move', targetSpace: 5 } // Nearest spaceport logic handled in game
    },
    {
        id: 3,
        type: 'random-events',
        title: 'Time Dilation',
        description: 'Go back 3 spaces.',
        action: { type: 'move', value: -3 }
    },
    {
        id: 4,
        type: 'random-events',
        title: 'Gravity Well',
        description: 'Advance to Interstellar Prison. Do not pass Hyperwarp. Do not collect 200 credits.',
        action: { type: 'move', targetSpace: 10 }
    },
    {
        id: 5,
        type: 'random-events',
        title: 'Solar Flare',
        description: 'Advance to the nearest Utility. If unowned, you may buy it. If owned, pay owner 10x the dice roll.',
        action: { type: 'move', targetSpace: 12 }
    },
    {
        id: 6,
        type: 'random-events',
        title: 'Hyperspace Jump',
        description: 'Take a trip to Alpha Spaceport. If you pass Hyperwarp, collect 200 credits.',
        action: { type: 'move', targetSpace: 5 }
    },
    {
        id: 7,
        type: 'random-events',
        title: 'Asteroid Field',
        description: 'Go directly to Interstellar Prison. Do not pass Hyperwarp. Do not collect 200 credits.',
        action: { type: 'jail' }
    },
    {
        id: 8,
        type: 'random-events',
        title: 'Nebula Navigation',
        description: 'Advance to the nearest Spaceport.',
        action: { type: 'move', targetSpace: 15 }
    },
    
    // Money/opportunity cards
    {
        id: 9,
        type: 'random-events',
        title: 'Mining Rights',
        description: 'You have been elected Chairman of the Mining Guild. Pay each player 50 credits.',
        action: { type: 'money', value: -50 } // Per player, handled in game
    },
    {
        id: 10,
        type: 'random-events',
        title: 'Trade Route',
        description: 'Your trading fleet has returned. Collect 150 credits.',
        action: { type: 'money', value: 150 }
    },
    {
        id: 11,
        type: 'random-events',
        title: 'Pirate Raid',
        description: 'Pirates have raided your cargo. Pay 15 credits.',
        action: { type: 'money', value: -15 }
    },
    {
        id: 12,
        type: 'random-events',
        title: 'Alien Artifact',
        description: 'You discovered a valuable alien artifact. Collect 100 credits.',
        action: { type: 'money', value: 100 }
    },
    {
        id: 13,
        type: 'random-events',
        title: 'Space Station Repairs',
        description: 'Pay 25 credits for repairs on each of your colonies and cities.',
        action: { type: 'repairs', perHouse: 25, perHotel: 100 }
    },
    {
        id: 14,
        type: 'random-events',
        title: 'Lottery Win',
        description: 'You won the Galactic Lottery! Collect 100 credits from the lottery pool.',
        action: { type: 'lottery', value: 100 }
    },
    {
        id: 15,
        type: 'random-events',
        title: 'Get Out of Interstellar Prison Free',
        description: 'This card may be kept until needed or sold.',
        action: { type: 'get-out-of-jail' }
    },
    {
        id: 16,
        type: 'random-events',
        title: 'Wormhole Collapse',
        description: 'Pay each player 50 credits for emergency evacuation.',
        action: { type: 'money', value: -50 } // Per player
    }
];

export function shuffleChanceCards(seed?: string): Card[] {
    // Simple shuffle - in production, use seedrandom for deterministic shuffling
    const cards = [...CHANCE_CARDS];
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}

