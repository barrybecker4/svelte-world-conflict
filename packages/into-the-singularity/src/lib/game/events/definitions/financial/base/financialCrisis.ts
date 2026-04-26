import type { BlackSwanEvent } from '../../../../types';

export const FINANCIAL_CRISIS_EVENT: BlackSwanEvent = {
    id: 'financial_crisis',
    name: 'Major Financial Crisis',
    description: 'A systemic financial crisis causing widespread economic disruption.',
    baseProbability: 0.02,
    severity: 5,
    duration: { type: 'years', count: 2 },
    assetsAffected: ['stock_index', 'bond_index'],
    blockedByEvents: ['bitcoin_standard'],
    primaryEffects: [
        { type: 'debt_to_gdp_change', absolute: 0.1, description: 'Debt-to-GDP increases 10%' },
        { type: 'stock_change', factor: 0.6, description: 'Stock markets drop 40%' },
        {
            type: 'industry_tam_multiply',
            target: 'finance',
            factor: 0.65,
            description: 'Finance industry TAM decreases 35%'
        },
        { type: 'gdp_change', absolute: -0.05, description: 'GDP growth drops 5%' },
        { type: 'unemployment_change', absolute: 0.04, description: 'Unemployment increases 4%' },
        { type: 'fiat_confidence_change', absolute: -15, description: 'Fiat confidence drops 15 points' },
        { type: 'market_sentiment_change', absolute: -50, description: 'Market sentiment drops 50 points' },
        { type: 'fear_index_change', absolute: 60, description: 'Fear index increases 60 points' },
        {
            type: 'structural_regime_shift',
            target: 'financial_crisis',
            structuralRegimeShift: {
                durationYears: 5,
                decayRate: 0.2,
                assetMultipliers: { stock_index: -0.02, bond_index: -0.015 }
            },
            description: 'Long-term risk aversion and capital market stress'
        }
    ],
    secondaryEffects: [
        {
            probability: 0.4,
            effect: {
                type: 'bitcoin_adoption_change',
                absolute: 10,
                description: 'Bitcoin adoption increases 10%'
            },
            description: 'Crisis in traditional finance drives flight to Bitcoin'
        },
        {
            probability: 0.45,
            effect: { type: 'inflation_change', absolute: 0.03, description: 'Inflation increases 3%' },
            description: 'Temporary high inflation from loss of currency confidence'
        },
        {
            probability: 0.3,
            effect: { type: 'inflation_change', absolute: -0.03, description: 'Inflation decreases 3%' },
            description: 'Recession and demand collapse cause deflationary shock'
        },
        {
            probability: 0.5,
            effect: { type: 'debt_to_gdp_change', absolute: 0.1, description: 'Debt-to-GDP increases 10%' },
            description: 'Bailouts and stimulus increase sovereign debt'
        }
    ],
    cascadeTriggers: [
        { targetEvent: 'sovereign_debt_crisis', probability: 0.4, delay: { type: 'months', count: 6 } },
        { targetEvent: 'inflation_spike', probability: 0.3, delay: { type: 'months', count: 3 } },
        { targetEvent: 'btc_quantum_proof', probability: 0.2, delay: { type: 'months', count: 5 } },
        { targetEvent: 'depression', probability: 0.05, delay: { type: 'months', count: 10 } }
    ]
};
