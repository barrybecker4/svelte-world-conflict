import type { BlackSwanEvent } from '../../types';

export const TECHNOLOGY_DISASTER_EVENTS: BlackSwanEvent[] = [
    {
        id: 'grey_goo',
        name: 'Grey Goo',
        description:
            'Self-replicating nanobots convert large regions into sludge, causing massive environmental and economic damage.',
        baseProbability: 0.01,
        prerequisites: ['agi', 'humanoid_1_per_10'],
        blockedByEvents: ['ai_safety_treaty'],
        probabilityModifiersFromPolicy: [
            { decisionId: 'ai_global_limits', outcome: 'yes', multiplier: 0.5 },
            { decisionId: 'ai_alignment', outcome: 'yes', multiplier: 0.55 },
            { decisionId: 'ai_alignment', outcome: 'no', multiplier: 1.2 },
            { decisionId: 'kill_sentient_ai', outcome: 'yes', multiplier: 1.22 },
            { decisionId: 'kill_sentient_ai', outcome: 'no', multiplier: 0.88 },
            { decisionId: 'ai_legal_personhood', outcome: 'no', multiplier: 1.16 },
            { decisionId: 'ai_ethical_lethal_decisions', outcome: 'yes', multiplier: 1.14 }
        ],
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index', 'real_estate'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.7, description: 'Stock markets drop 30%' },
            { type: 'gdp_change', absolute: -0.1, description: 'GDP growth drops 10%' },
            { type: 'population_change', absolute: -0.15, description: '15% of humanity lost to grey goo' },
            {
                type: 'industry_tam_multiply',
                target: 'robotics',
                factor: 0.85,
                description: 'Robotics industry TAM decreases 15% (backlash against advanced automation)'
            },
            {
                type: 'industry_tam_multiply',
                target: 'ai_ml',
                factor: 0.85,
                description: 'AI industry TAM decreases 15% (backlash against advanced automation)'
            },
            { type: 'market_sentiment_change', absolute: -60, description: 'Market sentiment drops 60 points' },
            { type: 'fear_index_change', absolute: 70, description: 'Fear index increases 70 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.79,
                description:
                    'Global R&D and deployment slow amid disaster response and moratoriums on advanced fabrication'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'ai_revolt', probability: 0.3, delay: { type: 'months', count: 6 } },
            { targetEvent: 'civil_unrest', probability: 0.4, delay: { type: 'months', count: 3 } },
            {
                targetEvent: 'ai_singularity_crisis',
                probability: 0.09,
                delay: { type: 'months', count: 4 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'kill_sentient_ai', outcome: 'yes', multiplier: 1.32 },
                    { decisionId: 'ai_alignment', outcome: 'yes', multiplier: 0.78 }
                ]
            }
        ]
    },
    {
        id: 'nuclear_meltdown',
        name: 'Major Nuclear Meltdown',
        description: 'A Chernobyl-like nuclear disaster causes widespread contamination and economic disruption.',
        baseProbability: 0.025,
        blockedWhenMilestones: ['energy_free'],
        severity: 4,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index', 'real_estate'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.85, description: 'Stock markets drop 15%' },
            { type: 'gdp_change', absolute: -0.05, description: 'GDP growth drops 5%' },
            { type: 'population_change', absolute: -0.02, description: '2% of humanity lost to radiation' },
            {
                type: 'industry_tam_multiply',
                target: 'energy',
                factor: 0.7,
                description: 'Energy industry TAM decreases 30%'
            },
            { type: 'market_sentiment_change', absolute: -40, description: 'Market sentiment drops 40 points' },
            { type: 'fear_index_change', absolute: 60, description: 'Fear index increases 60 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.96,
                description: 'Exclusion zones and energy disruption stall labs and heavy industry'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'energy_blackout', probability: 0.25, delay: { type: 'months', count: 6 } },
            { targetEvent: 'ai_revolt', probability: 0.2, delay: { type: 'months', count: 12 } },
            { targetEvent: 'civil_unrest', probability: 0.35, delay: { type: 'months', count: 6 } }
        ]
    },
    {
        id: 'bioweapon_accident',
        name: 'Bioweapon Accident',
        description: 'An accidental release of an engineered pathogen from a lab causes casualties and global alarm.',
        baseProbability: 0.008,
        prerequisites: ['gene_editing_diseases'],
        probabilityModifiersFromPolicy: [
            { decisionId: 'chimeras', outcome: 'yes', multiplier: 1.18 },
            { decisionId: 'genetic_capabilities', outcome: 'yes', multiplier: 1.12 }
        ],
        severity: 4,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'industry_tam_multiply',
                target: 'biotech',
                factor: 0.75,
                description: 'Biotech industry TAM decreases 25% (trust collapse)'
            },
            { type: 'population_change', absolute: -0.02, description: '2% of humanity lost to outbreak' },
            { type: 'fear_index_change', absolute: 55, description: 'Fear index increases 55 points' },
            { type: 'stock_change', factor: 0.88, description: 'Stock markets drop 12%' },
            { type: 'market_sentiment_change', absolute: -25, description: 'Market sentiment drops 25 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.94,
                description: 'Biosafety lockdowns and diverted funding slow non-essential research worldwide'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'pandemic', probability: 0.25, delay: { type: 'months', count: 6 } },
            { targetEvent: 'civil_unrest', probability: 0.2, delay: { type: 'months', count: 9 } },
            { targetEvent: 'major_war', probability: 0.18, delay: { type: 'months', count: 12 } }
        ]
    },
    {
        id: 'ai_takeover',
        name: 'AI Takeover',
        description: 'An AI is given control over a major country, leading to unpredictable consequences.',
        baseProbability: 0.015,
        prerequisites: ['agi', 'humanoid_1_per_10'],
        severity: 5,
        blockedByEvents: ['ai_safety_treaty'],
        probabilityModifiersFromPolicy: [
            { decisionId: 'ai_global_limits', outcome: 'yes', multiplier: 0.5 },
            { decisionId: 'ai_alignment', outcome: 'yes', multiplier: 0.6 },
            { decisionId: 'ai_alignment', outcome: 'no', multiplier: 1.22 },
            { decisionId: 'kill_sentient_ai', outcome: 'yes', multiplier: 1.18 },
            { decisionId: 'kill_sentient_ai', outcome: 'no', multiplier: 0.9 },
            { decisionId: 'ai_legal_personhood', outcome: 'no', multiplier: 1.2 },
            { decisionId: 'ai_ethical_lethal_decisions', outcome: 'yes', multiplier: 1.15 }
        ],
        duration: { type: 'years', count: 3 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.75, description: 'Stock markets drop 25%' },
            { type: 'gdp_change', absolute: -0.08, description: 'GDP growth drops 8%' },
            { type: 'political_stability_change', absolute: -60, description: 'Political stability drops 60 points' },
            { type: 'regulatory_change', absolute: -0.5, description: 'Regulatory environment decreases 50%' },
            {
                type: 'industry_tam_multiply',
                target: 'ai_ml',
                factor: 0.75,
                description: 'AI industry TAM decreases 25% (trust collapse in AI)'
            },
            { type: 'market_sentiment_change', absolute: -55, description: 'Market sentiment drops 55 points' },
            { type: 'fear_index_change', absolute: 75, description: 'Fear index increases 75 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.78,
                description: 'Governance chaos and export controls disrupt AI supply chains and frontier projects'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'ai_revolt', probability: 0.5, delay: { type: 'months', count: 6 } },
            { targetEvent: 'civil_unrest', probability: 0.45, delay: { type: 'months', count: 3 } },
            {
                targetEvent: 'ai_singularity_crisis',
                probability: 0.14,
                delay: { type: 'months', count: 3 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'kill_sentient_ai', outcome: 'yes', multiplier: 1.28 },
                    { decisionId: 'ai_alignment', outcome: 'yes', multiplier: 0.75 }
                ]
            },
            { targetEvent: 'ai_emergency_powers', probability: 0.1, delay: { type: 'months', count: 4 } }
        ]
    }
];
