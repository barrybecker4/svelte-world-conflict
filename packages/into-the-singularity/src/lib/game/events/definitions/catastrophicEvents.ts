import type { BlackSwanEvent } from '../../types';

/** Cascade-only: from hyperinflation or nuclear_war_limited. Blocked if currency reset to Bitcoin avoided collapse. */
const SOCIETAL_COLLAPSE_EVENT: BlackSwanEvent = {
    id: 'societal_collapse',
    name: 'Societal Collapse',
    description:
        'Institutional failure—or nuclear devastation—lead to a Mad Max–like collapse: supply chains break, rule of law erodes, population plummets.',
    baseProbability: 0,
    severity: 5,
    duration: { type: 'years_random', min: 3, max: 11 },
    blockedByEvents: ['bitcoin_standard'],
    assetsAffected: ['stock_index', 'bond_index', 'real_estate'],
    primaryEffects: [
        { type: 'population_change', absolute: -0.2, description: '20% of humanity lost' },
        { type: 'gdp_change', absolute: -0.15, description: 'GDP growth drops 15%' },
        { type: 'political_stability_change', absolute: -80, description: 'Political stability collapses' },
        { type: 'market_sentiment_change', absolute: -90, description: 'Market sentiment collapses' },
        { type: 'fiat_confidence_change', absolute: -98, description: 'Fiat confidence destroyed' },
        {
            type: 'tech_progress_event_factor',
            factor: 0.42,
            description: 'Institutional collapse and broken supply chains halt most coordinated R&D'
        }
    ],
    secondaryEffects: [],
    cascadeTriggers: [
        { targetEvent: 'lost_generation_dark_age', probability: 0.4, delay: { type: 'years', count: 3 } },
        { targetEvent: 'humanity_wipeout', probability: 0.1, delay: { type: 'months', count: 6 } }
    ]
};

export const CATASTROPHIC_EVENTS: BlackSwanEvent[] = [
    {
        id: 'climate_catastrophe',
        name: 'Climate Catastrophe',
        description: 'Extreme weather events and sea level rise cause massive economic disruption and displacement.',
        baseProbability: 0.025,
        severity: 4,
        duration: { type: 'years_random', min: 3, max: 10 },
        blockedByPolicy: [{ decisionId: 'terraforming', outcome: 'yes' }],
        assetsAffected: ['stock_index', 'real_estate'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.85, description: 'Stock markets drop 15%' },
            { type: 'gdp_change', absolute: -0.06, description: 'GDP growth drops 6%' },
            { type: 'population_change', absolute: -0.04, description: '4% of humanity lost to climate disasters' },
            {
                type: 'industry_tam_multiply',
                target: 'energy',
                factor: 1.3,
                description: 'Energy industry TAM increases 30% (renewable push)'
            },
            { type: 'market_sentiment_change', absolute: -30, description: 'Market sentiment drops 30 points' },
            { type: 'fear_index_change', absolute: 50, description: 'Fear index increases 50 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.88,
                description: 'Displacement and infrastructure loss divert talent and capital from long-horizon science'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'refugee_crisis', probability: 0.25, delay: { type: 'months', count: 9 } },
            { targetEvent: 'civil_unrest', probability: 0.3, delay: { type: 'months', count: 6 } },
            { targetEvent: 'societal_collapse', probability: 0.1, delay: { type: 'months', count: 18 } },
            { targetEvent: 'resource_depletion', probability: 0.2, delay: { type: 'months', count: 12 } }
        ]
    },
    {
        id: 'asteroid_impact',
        name: 'Asteroid Impact',
        description:
            'A kilometer-wide asteroid collides with Earth, causing regional devastation and global economic shock.',
        baseProbability: 0.0014,
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.6, description: 'Stock markets drop 40%' },
            { type: 'gdp_change', absolute: -0.12, description: 'GDP growth drops 12%' },
            { type: 'population_change', absolute: -0.08, description: '8% of humanity lost to impact' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.35,
                description: 'Defense industry TAM increases 35% (planetary defense)'
            },
            { type: 'market_sentiment_change', absolute: -70, description: 'Market sentiment drops 70 points' },
            { type: 'fear_index_change', absolute: 85, description: 'Fear index increases 85 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.55,
                description: 'Regional wipeout and dust clouds disrupt research networks and logistics worldwide'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'climate_catastrophe', probability: 0.5, delay: { type: 'months', count: 1 } },
            { targetEvent: 'refugee_crisis', probability: 0.2, delay: { type: 'months', count: 12 } },
            { targetEvent: 'major_war', probability: 0.1, delay: { type: 'months', count: 6 } },
            { targetEvent: 'pandemic', probability: 0.05, delay: { type: 'months', count: 9 } },
            { targetEvent: 'humanity_wipeout', probability: 0.05, delay: { type: 'months', count: 12 } }
        ]
    },
    {
        id: 'quantum_cryptography_break',
        name: 'Quantum Cryptography Break',
        description: 'Quantum computers break all existing encryption, causing financial chaos and security collapse.',
        baseProbability: 0.023,
        prerequisites: ['quantum_supremacy'],
        probabilityModifiersFromPolicy: [
            { decisionId: 'quantum_crack_weapons', outcome: 'yes', multiplier: 0.74 },
            { decisionId: 'quantum_crack_weapons', outcome: 'no', multiplier: 1.17 }
        ],
        severity: 4,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.75, description: 'Stock markets drop 25%' },
            { type: 'stock_change', target: 'bond_index', factor: 0.8, description: 'Bond markets drop 20%' },
            {
                type: 'industry_tam_multiply',
                target: 'finance',
                factor: 0.6,
                description: 'Finance industry TAM decreases 40%'
            },
            { type: 'fiat_confidence_change', absolute: -25, description: 'Fiat confidence drops 25 points' },
            {
                type: 'bitcoin_adoption_change',
                absolute: 15,
                description:
                    'Bitcoin adoption +15% if already quantum-proof (safe haven), -15% otherwise (loss of trust until proofed)'
            },
            { type: 'market_sentiment_change', absolute: -50, description: 'Market sentiment drops 50 points' },
            { type: 'fear_index_change', absolute: 65, description: 'Fear index increases 65 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.82,
                description: 'Emergency migration and trust collapse slow digital and quantum R&D roadmaps'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'financial_crisis', probability: 0.4, delay: { type: 'months', count: 3 } },
            { targetEvent: 'bitcoin_quantum_crack', probability: 0.3, delay: { type: 'months', count: 1 } }
        ]
    },
    {
        id: 'resource_depletion',
        name: 'Resource Depletion',
        description: 'Critical resource shortages cause economic disruption and geopolitical tensions.',
        baseProbability: 0.019,
        blockedWhenMilestones: ['fusion_40_percent'],
        severity: 3,
        duration: { type: 'years_random', min: 2, max: 8 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.85, description: 'Stock markets drop 15%' },
            { type: 'gdp_change', absolute: -0.04, description: 'GDP growth drops 4%' },
            { type: 'inflation_change', absolute: 0.03, description: 'Inflation increases 3%' },
            { type: 'energy_cost_change', factor: 1.4, description: 'Energy costs increase 40%' },
            {
                type: 'industry_tam_multiply',
                target: 'energy',
                factor: 1.25,
                description:
                    'Energy industry TAM increases 25% (scarcity drives higher prices and investment in alternatives)'
            },
            { type: 'market_sentiment_change', absolute: -30, description: 'Market sentiment drops 30 points' },
            { type: 'fear_index_change', absolute: 40, description: 'Fear index increases 40 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.91,
                description: 'Input scarcity and rerouted investment delay materials and energy-intensive research'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'energy_blackout', probability: 0.2, delay: { type: 'months', count: 9 } },
            { targetEvent: 'major_war', probability: 0.2, delay: { type: 'months', count: 18 } },
            { targetEvent: 'civil_unrest', probability: 0.35, delay: { type: 'months', count: 6 } },
            { targetEvent: 'regional_secession_crisis', probability: 0.12, delay: { type: 'months', count: 10 } }
        ]
    },
    {
        id: 'energy_blackout',
        name: 'Energy Blackout',
        description: 'Prolonged grid failure or energy supply collapse disrupts industry and drags down the economy.',
        baseProbability: 0,
        severity: 4,
        duration: { type: 'months', count: 6 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'energy_cost_change', factor: 1.4, description: 'Energy costs increase 40%' },
            { type: 'gdp_change', absolute: -0.04, description: 'GDP growth drops 4%' },
            { type: 'market_sentiment_change', absolute: -25, description: 'Market sentiment drops 25 points' },
            {
                type: 'industry_tam_multiply',
                target: 'energy',
                factor: 1.2,
                description: 'Energy industry TAM increases 20% (scramble for supply)'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.88,
                description: 'Rolling outages and factory idling interrupt experiments and chip fabrication'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    SOCIETAL_COLLAPSE_EVENT
];
