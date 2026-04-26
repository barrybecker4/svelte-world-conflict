import type { BlackSwanEvent } from '../../../../types';

export const SOVEREIGN_DEBT_CRISIS_EVENT: BlackSwanEvent = {
    id: 'sovereign_debt_crisis',
    name: 'Sovereign Debt Crisis',
    description: 'Major nations default on sovereign debt, shaking global financial markets.',
    baseProbability: 0.014,
    severity: 4,
    duration: { type: 'years', count: 1 },
    assetsAffected: ['stock_index', 'bond_index'],
    blockedByEvents: ['bitcoin_standard'],
    primaryEffects: [
        { type: 'debt_to_gdp_change', absolute: 0.15, description: 'Debt-to-GDP increases 15%' },
        { type: 'stock_change', target: 'bond_index', factor: 0.8, description: 'Bond markets drop 20%' },
        { type: 'stock_change', factor: 0.9, description: 'Stock markets drop 10%' },
        {
            type: 'industry_tam_multiply',
            target: 'finance',
            factor: 0.8,
            description: 'Finance industry TAM decreases 20%'
        },
        { type: 'fiat_confidence_change', absolute: -20, description: 'Fiat confidence drops 20 points' },
        { type: 'bitcoin_adoption_change', absolute: 12, description: 'Bitcoin adoption increases 12%' },
        { type: 'market_sentiment_change', absolute: -40, description: 'Market sentiment drops 40 points' },
        { type: 'fear_index_change', absolute: 50, description: 'Fear index increases 50 points' },
        {
            type: 'structural_regime_shift',
            target: 'sovereign_debt_crisis',
            structuralRegimeShift: {
                durationYears: 5,
                decayRate: 0.2,
                assetMultipliers: { stock_index: -0.015, bond_index: -0.02 }
            },
            description: 'Long-term sovereign risk repricing'
        }
    ],
    secondaryEffects: [
        {
            probability: 0.55,
            effect: { type: 'inflation_change', absolute: 0.04, description: 'Inflation increases 4%' },
            description: 'Temporary high inflation from sovereign debt monetization fears'
        }
    ],
    cascadeTriggers: [
        { targetEvent: 'austerity', probability: 0.2, delay: { type: 'months', count: 4 } },
        { targetEvent: 'global_cbdc_launch', probability: 0.3, delay: { type: 'months', count: 12 } },
        { targetEvent: 'inflation_spike', probability: 0.35, delay: { type: 'months', count: 2 } },
        { targetEvent: 'civil_unrest', probability: 0.3, delay: { type: 'months', count: 3 } },
        { targetEvent: 'authoritarian_rise', probability: 0.25, delay: { type: 'months', count: 6 } },
        { targetEvent: 'major_war', probability: 0.2, delay: { type: 'months', count: 9 } },
        { targetEvent: 'btc_quantum_proof', probability: 0.1, delay: { type: 'months', count: 6 } }
    ]
};
