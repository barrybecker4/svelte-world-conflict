import type { BlackSwanEvent } from '../../types';

export const EXTRAORDINARY_EVENTS: BlackSwanEvent[] = [
    {
        id: 'alien_collaboration',
        name: 'Alien Collaboration',
        description:
            'Humanity successfully collaborates with aliens, receiving advanced technology and economic benefits.',
        baseProbability: 0.0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            {
                type: 'tech_milestone_unlock',
                target: 'warp_speed',
                description: 'Unlock warp speed technology (or energy_free if already unlocked)'
            },
            { type: 'gdp_change', absolute: 0.05, description: 'GDP growth increases 5%' },
            { type: 'market_sentiment_change', absolute: 40, description: 'Market sentiment increases 40 points' },
            { type: 'fear_index_change', absolute: -30, description: 'Fear index decreases 30 points' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.5,
                description: 'Defense industry TAM increases 50% (space technology)'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
        id: 'alien_contact',
        name: 'Alien Contact',
        description: 'First contact with extraterrestrial intelligence is confirmed, causing global upheaval.',
        baseProbability: 0.003,
        severity: 5,
        duration: { type: 'years', count: 5 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.8, description: 'Stock markets drop 20%' },
            { type: 'fear_index_change', absolute: 90, description: 'Fear index increases 90 points' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.8,
                description: 'Defense industry TAM increases 80%'
            }
        ],
        secondaryEffects: [],
        cascadeMode: 'exclusive',
        cascadeTriggers: [
            { targetEvent: 'alien_collaboration', probability: 0.4, delay: { type: 'months', count: 3 } },
            { targetEvent: 'major_war', probability: 0.3, delay: { type: 'months', count: 6 } },
            { targetEvent: 'pandemic', probability: 0.2, delay: { type: 'months', count: 9 } },
            { targetEvent: 'humanity_wipeout', probability: 0.1, delay: { type: 'months', count: 12 } }
        ]
    },
    {
        id: 'meteor_strike',
        name: 'Large Meteor Strikes Earth',
        description: 'A kilometer wide meteor strikes earth causing catastrophe.',
        baseProbability: 0.001,
        severity: 5,
        duration: { type: 'years', count: 4 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'population_change', absolute: -0.05, description: '5% of humanity lost to impact and aftermath' },
            { type: 'stock_change', factor: 0.79, description: 'Stock markets drop 21%' },
            { type: 'fear_index_change', absolute: 90, description: 'Fear index increases 90 points' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.8,
                description: 'Defense industry TAM increases 80%'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'climate_catastrophe', probability: 0.5, delay: { type: 'months', count: 1 } },
            { targetEvent: 'major_war', probability: 0.1, delay: { type: 'months', count: 6 } },
            { targetEvent: 'pandemic', probability: 0.05, delay: { type: 'months', count: 9 } },
            { targetEvent: 'humanity_wipeout', probability: 0.05, delay: { type: 'months', count: 12 } }
        ]
    },
    {
        id: 'humanity_wipeout',
        name: 'Humanity Wiped Out',
        description: 'A catastrophic event wipes out humanity. The game ends immediately.',
        baseProbability: 0.0005,
        severity: 5,
        duration: { type: 'instant' },
        primaryEffects: [],
        secondaryEffects: [],
        cascadeTriggers: []
    }
];
