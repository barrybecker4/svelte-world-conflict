import type { BlackSwanEvent } from '../../../../types';

export const FLASH_CRASH_EVENT: BlackSwanEvent = {
    id: 'flash_crash',
    name: 'Flash Crash',
    description: 'A sudden, severe market crash triggered by algorithmic trading and panic selling.',
    baseProbability: 0.06,
    severity: 3,
    duration: { type: 'weeks', count: 2 },
    assetsAffected: ['stock_index'],
    primaryEffects: [
        { type: 'stock_change', factor: 0.85, description: 'Stock markets drop 15%' },
        {
            type: 'industry_tam_multiply',
            target: 'finance',
            factor: 0.9,
            description: 'Finance industry TAM decreases 10%'
        },
        { type: 'market_sentiment_change', absolute: -30, description: 'Market sentiment drops 30 points' },
        { type: 'fear_index_change', absolute: 25, description: 'Fear index increases 25 points' }
    ],
    secondaryEffects: [],
    cascadeTriggers: [
        { targetEvent: 'financial_crisis', probability: 0.15, delay: { type: 'months', count: 1 } },
        { targetEvent: 'btc_quantum_proof', probability: 0.05, delay: { type: 'months', count: 6 } }
    ]
};
