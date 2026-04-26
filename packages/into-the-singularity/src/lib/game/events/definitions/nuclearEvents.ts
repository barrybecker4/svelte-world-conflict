import type { BlackSwanEvent } from '../../types';

export const NUCLEAR_EVENTS: BlackSwanEvent[] = [
    {
        id: 'nuclear_war_limited',
        name: 'Limited Nuclear War',
        description:
            'A limited nuclear exchange destroys major cities, killing 10% of humanity and devastating economies.',
        baseProbability: 0.0,
        severity: 5,
        duration: { type: 'years_random', min: 3, max: 10 },
        assetsAffected: ['stock_index', 'bond_index', 'real_estate'],
        primaryEffects: [
            { type: 'population_change', absolute: -0.1, description: '10% of humanity destroyed' },
            { type: 'stock_change', factor: 0.5, description: 'Stock markets drop 50%' },
            { type: 'stock_change', target: 'bond_index', factor: 0.6, description: 'Bond markets drop 40%' },
            { type: 'gdp_change', absolute: -0.15, description: 'GDP growth drops 15%' },
            { type: 'unemployment_change', absolute: 0.1, description: 'Unemployment increases 10%' },
            { type: 'inflation_change', absolute: 0.08, description: 'Inflation increases 8%' },
            { type: 'fiat_confidence_change', absolute: -30, description: 'Fiat confidence drops 30 points' },
            { type: 'market_sentiment_change', absolute: -60, description: 'Market sentiment drops 60 points' },
            { type: 'fear_index_change', absolute: 85, description: 'Fear index increases 85 points' },
            { type: 'political_stability_change', absolute: -50, description: 'Political stability drops 50 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.81,
                description: 'Fallout zones, mobilization, and capital flight slow global R&D outside bunkered programs'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'nuclear_war_collapse', probability: 0.4, delay: { type: 'months', count: 12 } },
            { targetEvent: 'societal_collapse', probability: 0.35, delay: { type: 'months', count: 9 } },
            { targetEvent: 'energy_blackout', probability: 0.3, delay: { type: 'months', count: 2 } }
        ]
    },
    {
        id: 'nuclear_war_collapse',
        name: 'Nuclear War Collapse',
        description: 'Nuclear war escalates, destroying 90% of humanity and causing complete economic collapse.',
        baseProbability: 0.0,
        severity: 5,
        duration: { type: 'years_random', min: 4, max: 20 },
        assetsAffected: ['stock_index', 'bond_index', 'real_estate'],
        primaryEffects: [
            { type: 'population_change', absolute: -0.9, description: '90% of humanity destroyed' },
            { type: 'stock_change', factor: 0.2, description: 'Stock markets drop 80%' },
            { type: 'stock_change', target: 'bond_index', factor: 0.1, description: 'Bond markets drop 90%' },
            { type: 'gdp_change', absolute: -0.5, description: 'GDP growth drops 50%' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.4,
                description: 'Global R&D and tech deployment stall amid fallout and social collapse'
            },
            {
                type: 'life_expectancy_change',
                absolute: -38,
                description: 'Radiation, fallout, and environmental toxins cut population health and longevity'
            },
            { type: 'unemployment_change', absolute: 0.5, description: 'Unemployment increases 50%' },
            { type: 'inflation_change', absolute: 0.2, description: 'Inflation increases 20%' },
            { type: 'fiat_confidence_change', absolute: -80, description: 'Fiat confidence drops 80 points' },
            { type: 'market_sentiment_change', absolute: -90, description: 'Market sentiment drops 90 points' },
            { type: 'fear_index_change', absolute: 95, description: 'Fear index increases 95 points' },
            { type: 'political_stability_change', absolute: -90, description: 'Political stability drops 90 points' }
        ],
        secondaryEffects: [],
        cascadeMode: 'exclusive',
        cascadeTriggers: [
            { targetEvent: 'lost_generation_dark_age', probability: 0.7, delay: { type: 'months', count: 6 } },
            { targetEvent: 'nuclear_war_extinction', probability: 0.3, delay: { type: 'months', count: 6 } }
        ]
    },
    {
        id: 'nuclear_war_extinction',
        name: 'Nuclear War Extinction',
        description: 'Total nuclear war wipes out all life on Earth. The game ends immediately.',
        baseProbability: 0,
        severity: 5,
        duration: { type: 'instant' },
        primaryEffects: [{ type: 'population_change', absolute: -1.0, description: '100% of humanity destroyed' }],
        secondaryEffects: [],
        cascadeTriggers: []
    }
];
