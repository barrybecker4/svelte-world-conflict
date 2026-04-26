import type { BlackSwanEvent } from '../../types';

export const GEOPOLITICAL_EVENTS: BlackSwanEvent[] = [
    {
        id: 'major_war',
        name: 'Major War',
        description: 'A significant international conflict breaks out, disrupting global trade and markets.',
        baseProbability: 0.009,
        severity: 5,
        duration: { type: 'years_random', min: 1, max: 9 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'debt_to_gdp_change', absolute: 0.07, description: 'Debt-to-GDP increases 7%' },
            { type: 'population_change', absolute: -0.02, description: '2% of humanity lost to war' },
            { type: 'stock_change', factor: 0.75, description: 'Stock markets drop 25%' },
            { type: 'asset_price_change', target: 'gold', factor: 1.1, description: 'Gold rises 10% as safe haven' },
            { type: 'inflation_change', absolute: 0.04, description: 'Inflation increases 4%' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.5,
                description: 'Defense industry TAM increases 50%'
            },
            { type: 'market_sentiment_change', absolute: -35, description: 'Market sentiment drops 35 points' },
            { type: 'fear_index_change', absolute: 50, description: 'Fear index increases 50 points' },
            {
                type: 'structural_regime_shift',
                target: 'major_war',
                structuralRegimeShift: {
                    /** Overridden at activation to match the resolved random crisis length (3–10 years). */
                    durationYears: 5,
                    decayRate: 0.2,
                    assetMultipliers: { stock_index: -0.015, bond_index: -0.01 }
                },
                description: 'Long-term geopolitical risk premium'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.87,
                description: 'Trade embargoes and defense mobilization divert fabs, talent, and funding from civilian science'
            }
        ],
        secondaryEffects: [
            {
                probability: 0.3,
                effect: {
                    type: 'fear_index_change',
                    absolute: 30,
                    description: 'Fear index increases additional 30 points'
                },
                description: 'War escalates further'
            },
            {
                probability: 0.4,
                effect: {
                    type: 'bitcoin_adoption_change',
                    absolute: 6,
                    description: 'Bitcoin adoption increases 6% as hedge'
                },
                description: 'Flight to bitcoin as store of value'
            }
        ],
        cascadeTriggers: [
            { targetEvent: 'refugee_crisis', probability: 0.2, delay: { type: 'months', count: 12 } },
            { targetEvent: 'nuclear_war_limited', probability: 0.12, delay: { type: 'months', count: 4 } }
        ],
        repeatable: true
    },
    {
        id: 'terrorist_attack',
        name: 'Major Terrorist Attack',
        description: 'A devastating terrorist attack creates widespread fear and market disruption.',
        baseProbability: 0.02,
        severity: 3,
        duration: { type: 'weeks', count: 4 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.9, description: 'Stock markets drop 10%' },
            { type: 'asset_price_change', target: 'gold', factor: 1.05, description: 'Gold rises 5% as safe haven' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.15,
                description: 'Defense industry TAM increases 15%'
            },
            { type: 'fear_index_change', absolute: 50, description: 'Fear index increases 50 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.98,
                description: 'Short-term risk-off and travel restrictions slightly slow conferences and field work'
            }
        ],
        secondaryEffects: [
            {
                probability: 0.2,
                effect: {
                    type: 'bitcoin_adoption_change',
                    absolute: 4,
                    description: 'Bitcoin adoption increases 4% as hedge'
                },
                description: 'Flight to alternative stores of value'
            }
        ],
        cascadeTriggers: [],
        repeatable: true
    },
    {
        id: 'cyberattack',
        name: 'Major Cyberattack',
        description: 'A coordinated cyberattack targets critical infrastructure and financial systems.',
        baseProbability: 0.03,
        severity: 3,
        duration: { type: 'weeks', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.92, description: 'Stock markets drop 8%' },
            {
                type: 'industry_tam_multiply',
                target: 'finance',
                factor: 0.85,
                description: 'Finance industry TAM decreases 15%'
            },
            { type: 'market_sentiment_change', absolute: -25, description: 'Market sentiment drops 25 points' },
            { type: 'fear_index_change', absolute: 30, description: 'Fear index increases 30 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.96,
                description: 'Critical digital and lab infrastructure outages disrupt research workflows'
            }
        ],
        secondaryEffects: [
            {
                probability: 0.3,
                effect: {
                    type: 'bitcoin_adoption_change',
                    absolute: -3,
                    description: 'Bitcoin adoption decreases 3% due to security concerns'
                },
                description: 'Crypto infrastructure seen as vulnerable'
            }
        ],
        cascadeTriggers: [{ targetEvent: 'energy_blackout', probability: 0.2, delay: { type: 'months', count: 3 } }],
        repeatable: true
    },
    {
        id: 'presidential_assassination',
        name: 'Presidential Assassination',
        description: 'The assassination of a world leader creates political instability and market panic.',
        baseProbability: 0.005,
        severity: 4,
        duration: { type: 'months', count: 6 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.85, description: 'Stock markets drop 15%' },
            { type: 'asset_price_change', target: 'gold', factor: 1.08, description: 'Gold rises 8% as safe haven' },
            { type: 'fear_index_change', absolute: 70, description: 'Fear index increases 70 points' },
            { type: 'political_stability_change', absolute: -40, description: 'Political stability drops 40 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.93,
                description: 'Policy uncertainty and security crackdowns slow cross-border collaboration and hiring'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    }
];
