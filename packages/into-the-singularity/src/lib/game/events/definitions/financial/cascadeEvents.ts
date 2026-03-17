import type { BlackSwanEvent } from '../../../types';

const INFLATION_SPIKE_EVENT: BlackSwanEvent = {
    id: 'inflation_spike',
    name: 'Inflation Spike',
    description: 'Loss of confidence in fiat currency drives a temporary surge in inflation.',
    baseProbability: 0,
    severity: 3,
    duration: { type: 'months', count: 8 },
    assetsAffected: ['bond_index'],
    blockedByEvents: ['bitcoin_standard'],
    primaryEffects: [
        { type: 'inflation_change', absolute: 0.04, description: 'Inflation increases 4%' },
        { type: 'fiat_confidence_change', absolute: -8, description: 'Fiat confidence drops 8 points' },
        { type: 'market_sentiment_change', absolute: -15, description: 'Market sentiment drops 15 points' }
    ],
    secondaryEffects: [],
    cascadeTriggers: [
        { targetEvent: 'btc_quantum_proof', probability: 0.06, delay: { type: 'months', count: 5 } },
        { targetEvent: 'hyperinflation', probability: 0.5, delay: { type: 'months', count: 4 } }
    ]
};

const HYPERINFLATION_EVENT: BlackSwanEvent = {
    id: 'hyperinflation',
    name: 'Hyperinflation',
    description: 'Sustained high inflation spirals out of control. Currency loses value rapidly.',
    baseProbability: 0.002,
    severity: 5,
    duration: { type: 'months', count: 12 },
    prerequisites: ['inflation_20', 'debt_to_gdp_1'],
    blockedByEvents: ['bitcoin_standard'],
    primaryEffects: [
        { type: 'inflation_change', absolute: 0.3, description: 'Inflation spikes 30%' },
        { type: 'fiat_confidence_change', absolute: -50, description: 'Fiat confidence collapses' },
        { type: 'market_sentiment_change', absolute: -80, description: 'Market sentiment collapses' },
        { type: 'debt_to_gdp_change', absolute: 0.2, description: 'Debt-to-GDP surges 20%' },
        { type: 'asset_price_change', target: 'gold', factor: 1.8, description: 'Gold surges as store of value' },
        { type: 'bitcoin_price_change', factor: 2.1, description: 'Bitcoin surges as flight from fiat' }
    ],
    secondaryEffects: [],
    cascadeTriggers: [
        { targetEvent: 'currency_reset_bitcoin', probability: 0.4, delay: { type: 'months', count: 2 } },
        { targetEvent: 'civil_unrest', probability: 0.3, delay: { type: 'months', count: 3 } },
        { targetEvent: 'societal_collapse', probability: 0.25, delay: { type: 'months', count: 4 } },
        { targetEvent: 'authoritarian_rise', probability: 0.05, delay: { type: 'months', count: 6 } }
    ]
};

const CURRENCY_RESET_BITCOIN_EVENT: BlackSwanEvent = {
    id: 'currency_reset_bitcoin',
    name: 'Currency Reset: Bitcoin Standard',
    description: 'Hyperinflation forces the world to adopt Bitcoin as the monetary standard.',
    baseProbability: 0,
    severity: 4,
    duration: { type: 'instant' },
    blockedByEvents: ['bitcoin_standard'],
    requiredOccurredEvents: ['btc_quantum_proof'],
    primaryEffects: [
        { type: 'bitcoin_adoption_change', absolute: 98, description: 'Bitcoin adoption surges to 99%' },
        { type: 'fiat_confidence_change', absolute: -100, description: 'Fiat confidence destroyed' }
    ],
    secondaryEffects: [],
    cascadeTriggers: [],
    isGood: true
};

export const FINANCIAL_CASCADE_EVENTS: BlackSwanEvent[] = [
    INFLATION_SPIKE_EVENT,
    HYPERINFLATION_EVENT,
    CURRENCY_RESET_BITCOIN_EVENT
];
