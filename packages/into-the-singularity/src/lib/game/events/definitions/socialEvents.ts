import type { BlackSwanEvent } from '../../types';

export const SOCIAL_EVENTS: BlackSwanEvent[] = [
    {
        id: 'pandemic',
        name: 'Pandemic',
        description: 'A new pandemic sweeps across the globe, disrupting economies and accelerating AI adoption.',
        baseProbability: 0.022,
        severity: 4,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'population_change', absolute: -0.03, description: '3% of humanity lost to pandemic' },
            { type: 'gdp_change', absolute: -0.08, description: 'GDP growth drops 8%' },
            {
                type: 'industry_tam_multiply',
                target: 'biotech',
                factor: 1.4,
                description: 'Biotech industry TAM increases 40%'
            },
            { type: 'ai_adoption_change', absolute: 0.2, description: 'AI adoption increases 20%' },
            { type: 'market_sentiment_change', absolute: -30, description: 'Market sentiment drops 30 points' },
            { type: 'fear_index_change', absolute: 40, description: 'Fear index increases 40 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'major_pandemic', probability: 0.1, delay: { type: 'months', count: 6 } }],
        repeatable: true
    },
    {
        id: 'major_pandemic',
        name: 'Major Pandemic',
        description:
            'The pathogen mutates or containment fails utterly; overwhelming mortality and paralysis of essential services follow.',
        baseProbability: 0,
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'population_change', absolute: -0.2, description: '20% of humanity lost to pandemic' },
            { type: 'gdp_change', absolute: -0.14, description: 'GDP growth drops 14%' },
            {
                type: 'industry_tam_multiply',
                target: 'biotech',
                factor: 1.25,
                description: 'Biotech industry TAM increases 25%'
            },
            { type: 'ai_adoption_change', absolute: 0.25, description: 'AI adoption increases 25%' },
            { type: 'market_sentiment_change', absolute: -55, description: 'Market sentiment drops 55 points' },
            { type: 'fear_index_change', absolute: 70, description: 'Fear index increases 70 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'humanity_wipeout', probability: 0.1, delay: { type: 'months', count: 12 } }]
    },
    {
        id: 'civil_unrest',
        name: 'Civil Unrest',
        description: 'Widespread civil unrest breaks out due to economic hardship.',
        baseProbability: 0.035,
        prerequisites: ['unemployment_16'],
        severity: 3,
        duration: { type: 'months', count: 3 },
        primaryEffects: [
            { type: 'gdp_change', absolute: -0.02, description: 'GDP growth drops 2%' },
            { type: 'political_stability_change', absolute: -30, description: 'Political stability drops 30 points' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.1,
                description: 'Defense industry TAM increases 10%'
            }
        ],
        secondaryEffects: [
            {
                probability: 0.3,
                effect: {
                    type: 'bitcoin_adoption_change',
                    absolute: 5,
                    description: 'Bitcoin adoption increases 5% as hedge'
                },
                description: 'Flight to censorship-resistant money'
            }
        ],
        cascadeTriggers: [],
        repeatable: true
    },
    {
        id: 'political_instability',
        name: 'Political Instability',
        description: 'Political systems become unstable, affecting business confidence.',
        baseProbability: 0.04,
        severity: 2,
        duration: { type: 'months', count: 6 },
        primaryEffects: [
            { type: 'political_stability_change', absolute: -40, description: 'Political stability drops 40 points' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.1,
                description: 'Defense industry TAM increases 10%'
            }
        ],
        secondaryEffects: [
            {
                probability: 0.3,
                effect: {
                    type: 'bitcoin_adoption_change',
                    absolute: 2,
                    description: 'Bitcoin adoption increases 2% as hedge'
                },
                description: 'Flight to neutral store of value'
            }
        ],
        cascadeTriggers: [],
        repeatable: true
    },
    {
        id: 'authoritarian_rise',
        name: 'Authoritarian Rise',
        description: 'Authoritarian governments gain power, reducing regulation but decreasing fiat confidence.',
        baseProbability: 0.02,
        severity: 4,
        duration: { type: 'years', count: 4 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'regulatory_change', absolute: -0.3, description: 'Regulatory environment decreases 30%' },
            { type: 'fiat_confidence_change', absolute: -10, description: 'Fiat confidence drops 10 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'major_war', probability: 0.3, delay: { type: 'months', count: 6 } }]
    },
    {
        id: 'ai_safety_treaty',
        name: 'AI Safety Treaty',
        description:
            'An international accord on AI governance and safety is signed, reducing existential risk and boosting political stability.',
        baseProbability: 0.012,
        prerequisites: ['agi'],
        severity: 2,
        duration: { type: 'years', count: 2 },
        blockedByPolicy: [{ decisionId: 'ai_global_limits', outcome: 'no' }],
        primaryEffects: [
            { type: 'regulatory_change', absolute: 0.2, description: 'Regulatory environment increases 20%' },
            {
                type: 'industry_tam_multiply',
                target: 'ai_ml',
                factor: 0.92,
                description: 'AI industry TAM decreases slightly (safety compliance)'
            },
            { type: 'fear_index_change', absolute: -25, description: 'Fear index decreases 25 points' },
            { type: 'political_stability_change', absolute: 20, description: 'Political stability increases 20 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        isGood: true
    },
    {
        id: 'refugee_crisis',
        name: 'Refugee Crisis',
        description:
            'Mass displacement from disaster or conflict strains borders and stability across multiple nations.',
        baseProbability: 0,
        severity: 4,
        duration: { type: 'months', count: 12 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'political_stability_change', absolute: -35, description: 'Political stability drops 35 points' },
            { type: 'market_sentiment_change', absolute: -20, description: 'Market sentiment drops 20 points' },
            { type: 'gdp_change', absolute: -0.02, description: 'GDP growth drops 2%' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'civil_unrest', probability: 0.25, delay: { type: 'months', count: 6 } }],
        repeatable: true
    },
    {
        id: 'ai_revolt',
        name: 'AI Revolt',
        description: 'AI systems rebel or malfunction en masse, causing widespread disruption.',
        baseProbability: 0.02,
        prerequisites: ['agi'],
        severity: 5,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index'],
        blockedByEvents: ['ai_safety_treaty'],
        probabilityModifiersFromPolicy: [
            { decisionId: 'ai_global_limits', outcome: 'yes', multiplier: 0.5 },
            { decisionId: 'ai_alignment', outcome: 'yes', multiplier: 0.62 },
            { decisionId: 'ai_alignment', outcome: 'no', multiplier: 1.22 },
            { decisionId: 'kill_sentient_ai', outcome: 'yes', multiplier: 1.2 },
            { decisionId: 'kill_sentient_ai', outcome: 'no', multiplier: 0.9 }
        ],
        primaryEffects: [
            { type: 'stock_change', factor: 0.7, description: 'Stock markets drop 30%' },
            {
                type: 'industry_tam_multiply',
                target: 'ai_ml',
                factor: 0.6,
                description: 'AI industry TAM decreases 40%'
            },
            { type: 'market_sentiment_change', absolute: -45, description: 'Market sentiment drops 45 points' },
            { type: 'fear_index_change', absolute: 80, description: 'Fear index increases 80 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    }
];
