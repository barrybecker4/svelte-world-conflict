import type { BlackSwanEvent } from '../../types';

export const GEOPOLITICAL_EVENTS: BlackSwanEvent[] = [
    {
        id: 'major_war',
        name: 'Major War',
        description: 'A significant international conflict breaks out, disrupting global trade and markets.',
        baseProbability: 0.011,
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.75, description: 'Stock markets drop 25%' },
            { type: 'inflation_change', absolute: 0.04, description: 'Inflation increases 4%' },
            { type: 'industry_tam_multiply', target: 'defense', factor: 1.5, description: 'Defense industry TAM increases 50%' },
            { type: 'market_sentiment_change', absolute: -35, description: 'Market sentiment drops 35 points' },
            { type: 'fear_index_change', absolute: 50, description: 'Fear index increases 50 points' },
        ],
        secondaryEffects: [
            {
                probability: 0.3,
                effect: { type: 'fear_index_change', absolute: 30, description: 'Fear index increases additional 30 points' },
                description: 'War escalates further',
            },
        ],
        cascadeTriggers: [{ targetEvent: 'nuclear_war_limited', probability: 0.1, delay: { type: 'months', count: 5 } }],
    },
    {
        id: 'terrorist_attack',
        name: 'Major Terrorist Attack',
        description: 'A devastating terrorist attack creates widespread fear and market disruption.',
        baseProbability: 0.02,
        severity: 3,
        duration: { type: 'weeks', count: 4 },
        primaryEffects: [
            { type: 'stock_change', factor: 0.90, description: 'Stock markets drop 10%' },
            { type: 'fear_index_change', absolute: 50, description: 'Fear index increases 50 points' },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
    {
        id: 'cyberattack',
        name: 'Major Cyberattack',
        description: 'A coordinated cyberattack targets critical infrastructure and financial systems.',
        baseProbability: 0.04,
        severity: 3,
        duration: { type: 'weeks', count: 2 },
        primaryEffects: [
            { type: 'stock_change', factor: 0.92, description: 'Stock markets drop 8%' },
            { type: 'industry_tam_multiply', target: 'finance', factor: 0.85, description: 'Finance industry TAM decreases 15%' },
            { type: 'market_sentiment_change', absolute: -25, description: 'Market sentiment drops 25 points' },
            { type: 'fear_index_change', absolute: 30, description: 'Fear index increases 30 points' },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
    {
        id: 'presidential_assassination',
        name: 'Presidential Assassination',
        description: 'The assassination of a world leader creates political instability and market panic.',
        baseProbability: 0.005,
        severity: 4,
        duration: { type: 'months', count: 6 },
        primaryEffects: [
            { type: 'stock_change', factor: 0.85, description: 'Stock markets drop 15%' },
            { type: 'fear_index_change', absolute: 70, description: 'Fear index increases 70 points' },
            { type: 'political_stability_change', absolute: -40, description: 'Political stability drops 40 points' },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
];
