import type { BlackSwanEvent } from '../../types';

/**
 * Cross-cutting risks: supply chain, orbital infrastructure, geomagnetic storms,
 * fiscal stress, stablecoins, and diplomatic responses to the quantum transition.
 */
export const EMERGING_RISKS_EVENTS: BlackSwanEvent[] = [
    {
        id: 'supply_chain_collapse',
        name: 'Global Supply Chain Collapse',
        description:
            'Shipping chokepoints, input shortages, and vendor failures synchronize into a broad logistics shock. Factory floors idle and shelves thin out before prices spike.',
        baseProbability: 0.024,
        prerequisites: ['inflation_15'],
        severity: 3,
        duration: { type: 'months', count: 5 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'gdp_change', absolute: -0.03, description: 'GDP growth drops 3%' },
            { type: 'stock_change', factor: 0.92, description: 'Stock markets drop 8%' },
            { type: 'inflation_change', absolute: 0.02, description: 'Inflation increases 2%' },
            { type: 'energy_cost_change', factor: 1.12, description: 'Energy costs increase 12%' },
            { type: 'market_sentiment_change', absolute: -22, description: 'Market sentiment drops 22 points' },
            { type: 'fear_index_change', absolute: 35, description: 'Fear index increases 35 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.92,
                description: 'Parts shortages and shipping delays stall prototypes and factory bring-up'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'civil_unrest', probability: 0.22, delay: { type: 'months', count: 4 } },
            { targetEvent: 'resource_depletion', probability: 0.18, delay: { type: 'months', count: 8 } }
        ],
        repeatable: true
    },
    {
        id: 'kessler_syndrome',
        name: 'Kessler Syndrome',
        description:
            'A chain reaction of collisions in low Earth orbit destroys critical satellite infrastructure. Navigation, weather, and communications degrade worldwide.',
        baseProbability: 0.005,
        prerequisites: ['orbital_datacenters'],
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.78, description: 'Stock markets drop 22%' },
            { type: 'stock_change', target: 'bond_index', factor: 0.92, description: 'Bond markets drop 8%' },
            { type: 'gdp_change', absolute: -0.05, description: 'GDP growth drops 5%' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.25,
                description: 'Defense and space industry TAM increases 25% (salvage and replacement)'
            },
            {
                type: 'industry_tam_multiply',
                target: 'finance',
                factor: 0.92,
                description: 'Finance industry TAM decreases 8% (connectivity and latency shock)'
            },
            { type: 'market_sentiment_change', absolute: -40, description: 'Market sentiment drops 40 points' },
            { type: 'fear_index_change', absolute: 65, description: 'Fear index increases 65 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.78,
                description: 'LEO debris destroys comms and sensing; launch cadence and orbital labs stall'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'cyberattack', probability: 0.18, delay: { type: 'months', count: 2 } },
            { targetEvent: 'energy_blackout', probability: 0.12, delay: { type: 'months', count: 5 } },
            { targetEvent: 'major_war', probability: 0.1, delay: { type: 'months', count: 9 } }
        ]
    },
    {
        id: 'quantum_security_accord',
        name: 'Quantum Security Accord',
        description:
            'Major economies ratify coordinated post-quantum migration timelines and liability rules. Transition risk falls; trust in digital finance partially recovers.',
        baseProbability: 0.014,
        prerequisites: ['quantum_supremacy'],
        severity: 2,
        duration: { type: 'years', count: 3 },
        probabilityModifiersFromPolicy: [
            { decisionId: 'quantum_treaties', outcome: 'yes', multiplier: 2.2 },
            { decisionId: 'quantum_treaties', outcome: 'no', multiplier: 0.35 }
        ],
        primaryEffects: [
            { type: 'fiat_confidence_change', absolute: 8, description: 'Fiat confidence increases 8 points' },
            { type: 'fear_index_change', absolute: -18, description: 'Fear index decreases 18 points' },
            {
                type: 'industry_tam_multiply',
                target: 'finance',
                factor: 1.06,
                description: 'Finance industry TAM increases 6% (clarity on PQ migration)'
            },
            { type: 'market_sentiment_change', absolute: 15, description: 'Market sentiment increases 15 points' },
            {
                type: 'political_stability_change',
                absolute: 12,
                description: 'Political stability increases 12 points'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 1.04,
                description: 'Clear PQ timelines and liability rules unblock enterprise and finance modernization'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        isGood: true
    },
    {
        id: 'fiscal_cliff_standoff',
        name: 'Fiscal Cliff Standoff',
        description:
            'Legislatures fail to pass borrowing authority in time. Payments seize up, ratings agencies act, and sovereign spreads blow out until a deal emerges.',
        baseProbability: 0.025,
        prerequisites: ['debt_to_gdp_1'],
        severity: 3,
        duration: { type: 'weeks', count: 6 },
        blockedByEvents: ['bitcoin_standard'],
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.9, description: 'Stock markets drop 10%' },
            { type: 'stock_change', target: 'bond_index', factor: 0.88, description: 'Bond markets drop 12%' },
            { type: 'fiat_confidence_change', absolute: -14, description: 'Fiat confidence drops 14 points' },
            { type: 'market_sentiment_change', absolute: -28, description: 'Market sentiment drops 28 points' },
            { type: 'political_stability_change', absolute: -22, description: 'Political stability drops 22 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.96,
                description: 'Grant freezes and procurement paralysis delay grants, visas, and megaproject starts'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'sovereign_debt_crisis', probability: 0.23, delay: { type: 'months', count: 2 } },
            { targetEvent: 'inflation_spike', probability: 0.18, delay: { type: 'months', count: 1 } }
        ],
        repeatable: true
    },
    {
        id: 'solar_superstorm',
        name: 'Solar Superstorm',
        description:
            'A severe geomagnetic storm induces long-duration grid instability and transformer damage. Industry faces rolling outages and costly hardening mandates.',
        baseProbability: 0.01,
        severity: 4,
        duration: { type: 'months', count: 4 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'energy_cost_change', factor: 1.22, description: 'Energy costs increase 22%' },
            { type: 'gdp_change', absolute: -0.03, description: 'GDP growth drops 3%' },
            { type: 'stock_change', factor: 0.9, description: 'Stock markets drop 10%' },
            {
                type: 'industry_tam_multiply',
                target: 'energy',
                factor: 1.18,
                description: 'Energy industry TAM increases 18% (grid repair and redundancy)'
            },
            { type: 'fear_index_change', absolute: 45, description: 'Fear index increases 45 points' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.93,
                description: 'Grid hardening and transformer lead times divert capex from pure research'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'energy_blackout', probability: 0.32, delay: { type: 'months', count: 1 } },
            { targetEvent: 'cyberattack', probability: 0.12, delay: { type: 'months', count: 3 } }
        ],
        repeatable: true
    },
    {
        id: 'stablecoin_depeg',
        name: 'Stable-coin Dollar Depeg',
        description:
            'A systemically important stablecoin breaks its dollar peg amid reserve questions and run dynamics. On-chain liquidity vanishes and centralized finance (CeFi) contagion hits risk assets.',
        baseProbability: 0.021,
        probabilityModifiersFromPolicy: [
            { decisionId: 'strict_crypto_regulation', outcome: 'yes', multiplier: 0.7 },
            { decisionId: 'debank_crypto', outcome: 'yes', multiplier: 0.71 }
        ],
        severity: 3,
        duration: { type: 'months', count: 2 },
        blockedByEvents: ['bitcoin_standard'],
        assetsAffected: ['stock_index', 'bitcoin'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.91, description: 'Stock markets drop 9%' },
            { type: 'bitcoin_price_change', factor: 0.88, description: 'Bitcoin price drops 12% (liquidity pull)' },
            {
                type: 'bitcoin_adoption_change',
                absolute: 2,
                description: 'Bitcoin adoption increases 2% (flight to self-custody narrative)'
            },
            { type: 'fiat_confidence_change', absolute: -9, description: 'Fiat confidence drops 9 points' },
            {
                type: 'industry_tam_multiply',
                target: 'finance',
                factor: 0.88,
                description: 'Finance industry TAM decreases 12% (crypto counterparty stress)'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.97,
                description: 'Risk-off liquidity and hiring freezes trim startup and venture-funded R&D'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'financial_crisis', probability: 0.28, delay: { type: 'months', count: 1 } }],
        repeatable: true
    }
];
