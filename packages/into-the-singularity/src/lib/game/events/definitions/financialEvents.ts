import type { BlackSwanEvent } from '../../types';

export const FINANCIAL_EVENTS: BlackSwanEvent[] = [
    {
        id: 'flash_crash',
        name: 'Flash Crash',
        description: 'A sudden, severe market crash triggered by algorithmic trading and panic selling.',
        baseProbability: 0.06,
        severity: 3,
        duration: { type: 'weeks', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.85, description: 'Stock markets drop 15%' },
            { type: 'market_sentiment_change', absolute: -30, description: 'Market sentiment drops 30 points' },
            { type: 'fear_index_change', absolute: 25, description: 'Fear index increases 25 points' },
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'financial_crisis', probability: 0.15, delay: { type: 'months', count: 1 } }],
    },
    {
        id: 'financial_crisis',
        name: 'Major Financial Crisis',
        description: 'A systemic financial crisis causing widespread economic disruption.',
        baseProbability: 0.02,
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.60, description: 'Stock markets drop 40%' },
            { type: 'gdp_change', absolute: -0.05, description: 'GDP growth drops 5%' },
            { type: 'unemployment_change', absolute: 0.04, description: 'Unemployment increases 4%' },
            { type: 'fiat_confidence_change', absolute: -15, description: 'Fiat confidence drops 15 points' },
            { type: 'market_sentiment_change', absolute: -50, description: 'Market sentiment drops 50 points' },
            { type: 'fear_index_change', absolute: 60, description: 'Fear index increases 60 points' },
        ],
        secondaryEffects: [
            {
                probability: 0.3,
                effect: { type: 'bitcoin_adoption_change', absolute: 0.10, description: 'Bitcoin adoption increases 10%' },
                description: 'Crisis drives flight to Bitcoin',
            },
        ],
        cascadeTriggers: [{ targetEvent: 'sovereign_debt_crisis', probability: 0.4, delay: { type: 'months', count: 6 } }],
    },
    {
        id: 'sovereign_debt_crisis',
        name: 'Sovereign Debt Crisis',
        description: 'Major nations default on sovereign debt, shaking global financial markets.',
        baseProbability: 0.015,
        severity: 4,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'stock_change', target: 'bond_index', factor: 0.80, description: 'Bond markets drop 20%' },
            { type: 'stock_change', factor: 0.90, description: 'Stock markets drop 10%' },
            { type: 'fiat_confidence_change', absolute: -20, description: 'Fiat confidence drops 20 points' },
            { type: 'bitcoin_adoption_change', absolute: 0.12, description: 'Bitcoin adoption increases 12%' },
            { type: 'market_sentiment_change', absolute: -40, description: 'Market sentiment drops 40 points' },
            { type: 'fear_index_change', absolute: 50, description: 'Fear index increases 50 points' },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'civil_unrest', probability: 0.3, delay: { type: 'months', count: 3 } },
            { targetEvent: 'authoritarian_rise', probability: 0.25, delay: { type: 'months', count: 6 } },
            { targetEvent: 'major_war', probability: 0.2, delay: { type: 'months', count: 9 } },
        ],
    },
];
