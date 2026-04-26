import type { BlackSwanEvent } from '../../../../types';

/** Cascade-heavy: prolonged demand collapse after austerity or systemic crisis. */
export const DEPRESSION_EVENT: BlackSwanEvent = {
    id: 'depression',
    name: 'Economic Depression',
    description:
        'Deep, sustained slump: credit contracts, businesses fail, and unemployment stays elevated for years. Recovery is slow and politically toxic.',
    baseProbability: 0,
    severity: 5,
    duration: { type: 'years_random', min: 3, max: 7 },
    assetsAffected: ['stock_index', 'bond_index'],
    blockedByEvents: ['bitcoin_standard'],
    primaryEffects: [
        { type: 'gdp_change', absolute: -0.12, description: 'GDP growth drops 12%' },
        { type: 'unemployment_change', absolute: 0.08, description: 'Unemployment increases 8%' },
        { type: 'stock_change', factor: 0.72, description: 'Equity markets drop 28%' },
        { type: 'fiat_confidence_change', absolute: -22, description: 'Fiat confidence drops 22 points' },
        { type: 'market_sentiment_change', absolute: -55, description: 'Market sentiment drops 55 points' },
        { type: 'fear_index_change', absolute: 45, description: 'Fear index increases 45 points' },
        {
            type: 'structural_regime_shift',
            target: 'depression',
            structuralRegimeShift: {
                durationYears: 6,
                decayRate: 0.18,
                assetMultipliers: { stock_index: -0.02, bond_index: -0.015 }
            },
            description: 'Long deflationary bias and weak risk appetite'
        }
    ],
    secondaryEffects: [],
    cascadeTriggers: [
        { targetEvent: 'civil_unrest', probability: 0.35, delay: { type: 'months', count: 6 } },
        { targetEvent: 'bank_run_cascade', probability: 0.22, delay: { type: 'months', count: 4 } },
        { targetEvent: 'sovereign_debt_crisis', probability: 0.25, delay: { type: 'months', count: 12 } }
    ]
};
