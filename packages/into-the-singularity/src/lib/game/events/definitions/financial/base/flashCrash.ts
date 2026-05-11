import type { BlackSwanEvent } from '../../../../types';

export const FLASH_CRASH_STOCKS_EVENT: BlackSwanEvent = {
    id: 'flash_crash_stocks',
    name: 'Stock Market Flash Crash',
    description:
        'Liquidity vanishes in minutes: indices plunge about 20% on a chain of stops and algos, then mean-revert as circuit breakers and humans step in.',
    baseProbability: 0.04,
    severity: 3,
    duration: { type: 'weeks', count: 2 },
    assetsAffected: ['stock_index'],
    primaryEffects: [
        { type: 'stock_change', factor: 0.8, description: 'Stock markets drop 20%' },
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

export const FLASH_CRASH_CRYPTO_EVENT: BlackSwanEvent = {
    id: 'flash_crash_crypto',
    name: 'Crypto Exchange Flash Crash',
    description:
        'Leverage unwinds in seconds: spot BTC dumps about 30% before bouncing. Retail treats it as a stress test; some leave the asset class for good.',
    baseProbability: 0.03,
    severity: 3,
    duration: { type: 'weeks', count: 2 },
    assetsAffected: ['bitcoin'],
    primaryEffects: [
        { type: 'bitcoin_price_change', factor: 0.7, description: 'Bitcoin price drops 30%' },
        { type: 'bitcoin_adoption_change', absolute: -4, description: 'Bitcoin adoption decreases 4%' },
        { type: 'market_sentiment_change', absolute: -22, description: 'Market sentiment drops 22 points' },
        { type: 'fear_index_change', absolute: 20, description: 'Fear index increases 20 points' }
    ],
    secondaryEffects: [],
    cascadeTriggers: [
        {
            targetEvent: 'exchange_hack',
            probability: 0.08,
            delay: { type: 'months', count: 2 },
            delayJitterDays: 14,
            requiresMacroConditions: { minBitcoinAdoption: 12 }
        },
        { targetEvent: 'btc_quantum_proof', probability: 0.06, delay: { type: 'months', count: 6 } }
    ],
    repeatable: true
};
