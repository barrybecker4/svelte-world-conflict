import type { BlackSwanEvent } from '../../types';

/** Cascade-only: triggered by financial_crisis or sovereign_debt_crisis. Not in base probability roll. */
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

/** Cascade-only: triggered when inflation sustains 20%+ with high debt. Prerequisites checked at cascade fire. */
const HYPERINFLATION_EVENT: BlackSwanEvent = {
    id: 'hyperinflation',
    name: 'Hyperinflation',
    description: 'Sustained high inflation spirals out of control. Currency loses value rapidly.',
    baseProbability: 0,
    severity: 5,
    duration: { type: 'months', count: 12 },
    prerequisites: ['inflation_20', 'debt_to_gdp_1'],
    blockedByEvents: ['bitcoin_standard'],
    primaryEffects: [
        { type: 'inflation_change', absolute: 0.3, description: 'Inflation spikes 30%' },
        { type: 'fiat_confidence_change', absolute: -50, description: 'Fiat confidence collapses' },
        { type: 'market_sentiment_change', absolute: -80, description: 'Market sentiment collapses' },
        { type: 'debt_to_gdp_change', absolute: 0.2, description: 'Debt-to-GDP surges 20%' }
    ],
    secondaryEffects: [],
    cascadeTriggers: [
        { targetEvent: 'currency_reset_bitcoin', probability: 0.4, delay: { type: 'months', count: 2 } },
        { targetEvent: 'civil_unrest', probability: 0.3, delay: { type: 'months', count: 3 } },
        { targetEvent: 'societal_collapse', probability: 0.25, delay: { type: 'months', count: 4 } },
        { targetEvent: 'authoritarian_rise', probability: 0.05, delay: { type: 'months', count: 6 } }
    ]
};

/** Cascade-only: hyperinflation forces adoption of Bitcoin as monetary standard. */
const CURRENCY_RESET_BITCOIN_EVENT: BlackSwanEvent = {
    id: 'currency_reset_bitcoin',
    name: 'Currency Reset: Bitcoin Standard',
    description: 'Hyperinflation forces the world to adopt Bitcoin as the monetary standard.',
    baseProbability: 0,
    severity: 4,
    duration: { type: 'instant' },
    blockedByEvents: ['bitcoin_standard'],
    primaryEffects: [
        { type: 'bitcoin_adoption_change', absolute: 98, description: 'Bitcoin adoption surges to 99%' },
        { type: 'fiat_confidence_change', absolute: -100, description: 'Fiat confidence destroyed' }
    ],
    secondaryEffects: [],
    cascadeTriggers: [],
    isGood: true
};

/** Low probability when inflation and debt are high. Reduces inflation at cost of growth. */
const AUSTERITY_EVENT: BlackSwanEvent = {
    id: 'austerity',
    name: 'Austerity Measures',
    description: 'Governments implement severe spending cuts to rein in inflation and debt.',
    baseProbability: 0.005,
    severity: 3,
    duration: { type: 'years', count: 1 },
    prerequisites: ['inflation_15', 'debt_to_gdp_1'],
    blockedByEvents: ['bitcoin_standard'],
    primaryEffects: [
        { type: 'inflation_change', absolute: -0.03, description: 'Inflation decreases 3%' },
        { type: 'gdp_change', absolute: -0.02, description: 'GDP growth drops 2%' },
        { type: 'unemployment_change', absolute: 0.02, description: 'Unemployment increases 2%' },
        { type: 'debt_to_gdp_change', absolute: -0.05, description: 'Debt-to-GDP decreases 5%' }
    ],
    secondaryEffects: [],
    cascadeTriggers: []
};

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
    },
    {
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
            { targetEvent: 'btc_quantum_proof', probability: 0.25, delay: { type: 'months', count: 5 } }
        ]
    },
    {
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
            { targetEvent: 'inflation_spike', probability: 0.35, delay: { type: 'months', count: 2 } },
            { targetEvent: 'civil_unrest', probability: 0.3, delay: { type: 'months', count: 3 } },
            { targetEvent: 'authoritarian_rise', probability: 0.25, delay: { type: 'months', count: 6 } },
            { targetEvent: 'major_war', probability: 0.2, delay: { type: 'months', count: 9 } },
            { targetEvent: 'btc_quantum_proof', probability: 0.1, delay: { type: 'months', count: 6 } }
        ]
    },
    INFLATION_SPIKE_EVENT,
    HYPERINFLATION_EVENT,
    CURRENCY_RESET_BITCOIN_EVENT,
    AUSTERITY_EVENT
];
