/**
 * Social Admin Cards (Community Chest equivalent)
 * Space-themed cards focused on credits and community welfare
 */
import type { Card } from '$lib/game/entities/gameTypes';

export const SOCIAL_ADMIN_CARDS: Card[] = [
    // Money gain cards
    {
        id: 1,
        type: 'social-admin',
        title: 'Galactic Tax Refund',
        description: 'Collect 20 credits.',
        action: { type: 'money', value: 20 }
    },
    {
        id: 2,
        type: 'social-admin',
        title: 'Birthday Gift',
        description: 'It is your birthday. Collect 10 credits from each player.',
        action: { type: 'money', value: 10, collectFromEachPlayer: true }
    },
    {
        id: 3,
        type: 'social-admin',
        title: 'Insurance Maturity',
        description: 'Collect 100 credits.',
        action: { type: 'money', value: 100 }
    },
    {
        id: 4,
        type: 'social-admin',
        title: 'Stock Dividend',
        description: 'Collect 25 credits.',
        action: { type: 'money', value: 25 }
    },
    {
        id: 5,
        type: 'social-admin',
        title: 'Inheritance',
        description: 'You inherit 100 credits.',
        action: { type: 'money', value: 100 }
    },
    {
        id: 6,
        type: 'social-admin',
        title: 'Life Insurance Matures',
        description: 'Collect 100 credits.',
        action: { type: 'money', value: 100 }
    },
    {
        id: 7,
        type: 'social-admin',
        title: 'Consultant Fee',
        description: 'Collect 25 credits.',
        action: { type: 'money', value: 25 }
    },
    {
        id: 8,
        type: 'social-admin',
        title: 'Galactic Lottery',
        description: 'You won second prize in a beauty contest. Collect 10 credits.',
        action: { type: 'money', value: 10 }
    },

    // Money loss cards
    {
        id: 9,
        type: 'social-admin',
        title: 'Doctor\'s Fee',
        description: 'Pay 50 credits.',
        action: { type: 'money', value: -50 }
    },
    {
        id: 10,
        type: 'social-admin',
        title: 'School Fees',
        description: 'Pay 50 credits for school fees.',
        action: { type: 'money', value: -50 }
    },
    {
        id: 11,
        type: 'social-admin',
        title: 'Hospital Fees',
        description: 'Pay 100 credits.',
        action: { type: 'money', value: -100 }
    },
    {
        id: 12,
        type: 'social-admin',
        title: 'Street Repairs',
        description: 'Pay 40 credits for each colony and 115 credits for each city you own.',
        action: { type: 'repairs', perHouse: 40, perHotel: 115 }
    },
    {
        id: 13,
        type: 'social-admin',
        title: 'Galactic Tax',
        description: 'Pay 200 credits.',
        action: { type: 'money', value: -200 }
    },

    // Special cards
    {
        id: 14,
        type: 'social-admin',
        title: 'Get Out of Interstellar Prison Free',
        description: 'This card may be kept until needed or sold.',
        action: { type: 'get-out-of-jail' }
    },
    {
        id: 15,
        type: 'social-admin',
        title: 'Go to Interstellar Prison',
        description: 'Go directly to Interstellar Prison. Do not pass Hyperwarp. Do not collect 200 credits.',
        action: { type: 'jail', targetSpace: 0 }
    },
    {
        id: 16,
        type: 'social-admin',
        title: 'Advance to Hyperwarp',
        description: 'Go to Hyperwarp. Collect 200 credits.',
        action: { type: 'move', targetSpace: 10, value: 200 }
    }
];

export function shuffleSocialAdminCards(seed?: string): Card[] {
    // Simple shuffle - in production, use seedrandom for deterministic shuffling
    const cards = [...SOCIAL_ADMIN_CARDS];
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}

