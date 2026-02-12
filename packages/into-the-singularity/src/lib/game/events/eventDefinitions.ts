// Black Swan Event Definitions
// Based on spec from 04-POLITICS-EVENTS.md

import type { BlackSwanEvent } from '../types';

export const BLACK_SWAN_EVENTS: BlackSwanEvent[] = [
    // Financial Events
    {
        id: 'flash_crash',
        name: 'Flash Crash',
        description: 'A sudden, severe market crash triggered by algorithmic trading and panic selling.',
        baseProbability: 0.06,
        severity: 3,
        duration: { type: 'weeks', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.85,
                description: 'Stock markets drop 15%',
            },
            {
                type: 'market_sentiment_change',
                absolute: -30,
                description: 'Market sentiment drops 30 points',
            },
            {
                type: 'fear_index_change',
                absolute: 25,
                description: 'Fear index increases 25 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'financial_crisis',
                probability: 0.15,
                delay: { type: 'months', count: 1 },
            },
        ],
    },
    {
        id: 'financial_crisis',
        name: 'Major Financial Crisis',
        description: 'A systemic financial crisis causing widespread economic disruption.',
        baseProbability: 0.02,
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.60,
                description: 'Stock markets drop 40%',
            },
            {
                type: 'gdp_change',
                absolute: -0.05,
                description: 'GDP growth drops 5%',
            },
            {
                type: 'unemployment_change',
                absolute: 0.04,
                description: 'Unemployment increases 4%',
            },
            {
                type: 'fiat_confidence_change',
                absolute: -15,
                description: 'Fiat confidence drops 15 points',
            },
            {
                type: 'market_sentiment_change',
                absolute: -50,
                description: 'Market sentiment drops 50 points',
            },
            {
                type: 'fear_index_change',
                absolute: 60,
                description: 'Fear index increases 60 points',
            },
        ],
        secondaryEffects: [
            {
                probability: 0.3,
                effect: {
                    type: 'bitcoin_adoption_change',
                    absolute: 0.10,
                    description: 'Bitcoin adoption increases 10%',
                },
                description: 'Crisis drives flight to Bitcoin',
            },
        ],
        cascadeTriggers: [
            {
                targetEvent: 'sovereign_debt_crisis',
                probability: 0.4,
                delay: { type: 'months', count: 6 },
            },
        ],
    },
    {
        id: 'sovereign_debt_crisis',
        name: 'Sovereign Debt Crisis',
        description: 'Major nations default on sovereign debt, shaking global financial markets.',
        baseProbability: 0.015,
        severity: 4,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            {
                type: 'stock_change',
                target: 'bond_index',
                factor: 0.80,
                description: 'Bond markets drop 20%',
            },
            {
                type: 'stock_change',
                factor: 0.90,
                description: 'Stock markets drop 10%',
            },
            {
                type: 'fiat_confidence_change',
                absolute: -20,
                description: 'Fiat confidence drops 20 points',
            },
            {
                type: 'bitcoin_adoption_change',
                absolute: 0.12,
                description: 'Bitcoin adoption increases 12%',
            },
            {
                type: 'market_sentiment_change',
                absolute: -40,
                description: 'Market sentiment drops 40 points',
            },
            {
                type: 'fear_index_change',
                absolute: 50,
                description: 'Fear index increases 50 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'civil_unrest',
                probability: 0.3,
                delay: { type: 'months', count: 3 },
            },
            {
                targetEvent: 'authoritarian_rise',
                probability: 0.25,
                delay: { type: 'months', count: 6 },
            },
            {
                targetEvent: 'major_war',
                probability: 0.2,
                delay: { type: 'months', count: 9 },
            },
        ],
    },

    // Geopolitical Events
    {
        id: 'major_war',
        name: 'Major War',
        description: 'A significant international conflict breaks out, disrupting global trade and markets.',
        baseProbability: 0.011,
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.75,
                description: 'Stock markets drop 25%',
            },
            {
                type: 'inflation_change',
                absolute: 0.04,
                description: 'Inflation increases 4%',
            },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.5,
                description: 'Defense industry TAM increases 50%',
            },
            {
                type: 'market_sentiment_change',
                absolute: -35,
                description: 'Market sentiment drops 35 points',
            },
            {
                type: 'fear_index_change',
                absolute: 50,
                description: 'Fear index increases 50 points',
            },
        ],
        secondaryEffects: [
            {
                probability: 0.3,
                effect: {
                    type: 'fear_index_change',
                    absolute: 30,
                    description: 'Fear index increases additional 30 points',
                },
                description: 'War escalates further',
            },
        ],
        cascadeTriggers: [
            {
                targetEvent: 'nuclear_war_limited',
                probability: 0.1,
                delay: { type: 'months', count: 5 },
            },
        ],
    },
    {
        id: 'terrorist_attack',
        name: 'Major Terrorist Attack',
        description: 'A devastating terrorist attack creates widespread fear and market disruption.',
        baseProbability: 0.02,
        severity: 3,
        duration: { type: 'weeks', count: 4 },
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.90,
                description: 'Stock markets drop 10%',
            },
            {
                type: 'fear_index_change',
                absolute: 50,
                description: 'Fear index increases 50 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
    {
        id: 'cyberattack',
        name: 'Major Cyberattack',
        description: 'A coordinated cyberattack targets critical infrastructure and financial systems.',
        baseProbability: 0.04,
        severity: 3,
        duration: { type: 'weeks', count: 2 },
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.92,
                description: 'Stock markets drop 8%',
            },
            {
                type: 'industry_tam_multiply',
                target: 'finance',
                factor: 0.85,
                description: 'Finance industry TAM decreases 15%',
            },
            {
                type: 'market_sentiment_change',
                absolute: -25,
                description: 'Market sentiment drops 25 points',
            },
            {
                type: 'fear_index_change',
                absolute: 30,
                description: 'Fear index increases 30 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
    {
        id: 'presidential_assassination',
        name: 'Presidential Assassination',
        description: 'The assassination of a world leader creates political instability and market panic.',
        baseProbability: 0.005,
        severity: 4,
        duration: { type: 'months', count: 6 },
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.85,
                description: 'Stock markets drop 15%',
            },
            {
                type: 'fear_index_change',
                absolute: 70,
                description: 'Fear index increases 70 points',
            },
            {
                type: 'political_stability_change',
                absolute: -40,
                description: 'Political stability drops 40 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },

    // Social Events
    {
        id: 'pandemic',
        name: 'Major Pandemic',
        description: 'A new pandemic sweeps across the globe, disrupting economies and accelerating AI adoption.',
        baseProbability: 0.022,
        severity: 4,
        duration: { type: 'years', count: 1 },
        primaryEffects: [
            {
                type: 'gdp_change',
                absolute: -0.08,
                description: 'GDP growth drops 8%',
            },
            {
                type: 'industry_tam_multiply',
                target: 'biotech',
                factor: 1.4,
                description: 'Biotech industry TAM increases 40%',
            },
            {
                type: 'ai_adoption_change',
                absolute: 0.20,
                description: 'AI adoption increases 20%',
            },
            {
                type: 'market_sentiment_change',
                absolute: -30,
                description: 'Market sentiment drops 30 points',
            },
            {
                type: 'fear_index_change',
                absolute: 40,
                description: 'Fear index increases 40 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
    {
        id: 'civil_unrest',
        name: 'Civil Unrest',
        description: 'Widespread civil unrest breaks out due to economic hardship.',
        baseProbability: 0.035,
        prerequisites: ['unemployment_16'], // Requires unemployment > 15%
        severity: 3,
        duration: { type: 'months', count: 3 },
        primaryEffects: [
            {
                type: 'gdp_change',
                absolute: -0.02,
                description: 'GDP growth drops 2%',
            },
            {
                type: 'political_stability_change',
                absolute: -30,
                description: 'Political stability drops 30 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
    {
        id: 'political_instability',
        name: 'Political Instability',
        description: 'Political systems become unstable, affecting business confidence.',
        baseProbability: 0.04,
        severity: 2,
        duration: { type: 'months', count: 6 },
        primaryEffects: [
            {
                type: 'political_stability_change',
                absolute: -40,
                description: 'Political stability drops 40 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
    {
        id: 'authoritarian_rise',
        name: 'Authoritarian Rise',
        description: 'Authoritarian governments gain power, reducing regulation but decreasing fiat confidence.',
        baseProbability: 0.02,
        severity: 4,
        duration: { type: 'years', count: 4 },
        primaryEffects: [
            {
                type: 'regulatory_change',
                absolute: -0.30,
                description: 'Regulatory environment decreases 30%',
            },
            {
                type: 'fiat_confidence_change',
                absolute: -10,
                description: 'Fiat confidence drops 10 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'major_war',
                probability: 0.3,
                delay: { type: 'months', count: 6 },
            },
        ],
    },
    {
        id: 'ai_revolt',
        name: 'AI Revolt',
        description: 'AI systems rebel or malfunction en masse, causing widespread disruption.',
        baseProbability: 0.02,
        prerequisites: ['agi'], // Requires AGI milestone
        severity: 5,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.70,
                description: 'Stock markets drop 30%',
            },
            {
                type: 'industry_tam_multiply',
                target: 'ai_ml',
                factor: 0.60,
                description: 'AI industry TAM decreases 40%',
            },
            {
                type: 'market_sentiment_change',
                absolute: -45,
                description: 'Market sentiment drops 45 points',
            },
            {
                type: 'fear_index_change',
                absolute: 80,
                description: 'Fear index increases 80 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },

    // Bitcoin-Specific Events
    {
        id: 'nation_btc_reserve',
        name: 'Nation Adopts Bitcoin Reserve',
        description: 'A major nation adds Bitcoin to its reserves, driving adoption and price.',
        baseProbability: 0.05,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            {
                type: 'bitcoin_price_change',
                factor: 1.30,
                description: 'Bitcoin price increases 30%',
            },
            {
                type: 'bitcoin_adoption_change',
                absolute: 0.12,
                description: 'Bitcoin adoption increases 12%',
            },
            {
                type: 'fiat_confidence_change',
                absolute: -8,
                description: 'Fiat confidence drops 8 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
    {
        id: 'nation_btc_legal_tender',
        name: 'Nation Makes Bitcoin Legal Tender',
        description: 'A major nation declares Bitcoin legal tender, accelerating adoption.',
        baseProbability: 0.03,
        severity: 3,
        duration: { type: 'instant' },
        primaryEffects: [
            {
                type: 'bitcoin_price_change',
                factor: 1.50,
                description: 'Bitcoin price increases 50%',
            },
            {
                type: 'bitcoin_adoption_change',
                absolute: 0.18,
                description: 'Bitcoin adoption increases 18%',
            },
            {
                type: 'fiat_confidence_change',
                absolute: -15,
                description: 'Fiat confidence drops 15 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
    {
        id: 'exchange_hack',
        name: 'Major Exchange Hack',
        description: 'A major cryptocurrency exchange is hacked, shaking confidence.',
        baseProbability: 0.07,
        severity: 2,
        duration: { type: 'weeks', count: 2 },
        primaryEffects: [
            {
                type: 'bitcoin_price_change',
                factor: 0.80,
                description: 'Bitcoin price drops 20%',
            },
            {
                type: 'bitcoin_adoption_change',
                absolute: -0.05,
                description: 'Bitcoin adoption decreases 5%',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },

    // Nuclear War Events
    {
        id: 'nuclear_war_limited',
        name: 'Limited Nuclear War',
        description: 'A limited nuclear exchange destroys major cities, killing 10% of humanity and devastating economies.',
        baseProbability: 0.0, // Only triggered by cascade
        severity: 5,
        duration: { type: 'years', count: 3 },
        assetsAffected: ['stock_index', 'bond_index', 'real_estate'],
        primaryEffects: [
            {
                type: 'population_change',
                absolute: -0.10,
                description: '10% of humanity destroyed',
            },
            {
                type: 'stock_change',
                factor: 0.50,
                description: 'Stock markets drop 50%',
            },
            {
                type: 'stock_change',
                target: 'bond_index',
                factor: 0.60,
                description: 'Bond markets drop 40%',
            },
            {
                type: 'gdp_change',
                absolute: -0.15,
                description: 'GDP growth drops 15%',
            },
            {
                type: 'unemployment_change',
                absolute: 0.10,
                description: 'Unemployment increases 10%',
            },
            {
                type: 'inflation_change',
                absolute: 0.08,
                description: 'Inflation increases 8%',
            },
            {
                type: 'fiat_confidence_change',
                absolute: -30,
                description: 'Fiat confidence drops 30 points',
            },
            {
                type: 'market_sentiment_change',
                absolute: -60,
                description: 'Market sentiment drops 60 points',
            },
            {
                type: 'fear_index_change',
                absolute: 85,
                description: 'Fear index increases 85 points',
            },
            {
                type: 'political_stability_change',
                absolute: -50,
                description: 'Political stability drops 50 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'nuclear_war_collapse',
                probability: 0.4,
                delay: { type: 'months', count: 12 },
            },
        ],
    },
    {
        id: 'nuclear_war_collapse',
        name: 'Nuclear War Collapse',
        description: 'Nuclear war escalates, destroying 90% of humanity and causing complete economic collapse.',
        baseProbability: 0.0, // Only triggered by cascade
        severity: 5,
        duration: { type: 'years', count: 5 },
        assetsAffected: ['stock_index', 'bond_index', 'real_estate'],
        primaryEffects: [
            {
                type: 'population_change',
                absolute: -0.90,
                description: '90% of humanity destroyed',
            },
            {
                type: 'stock_change',
                factor: 0.20,
                description: 'Stock markets drop 80%',
            },
            {
                type: 'stock_change',
                target: 'bond_index',
                factor: 0.10,
                description: 'Bond markets drop 90%',
            },
            {
                type: 'gdp_change',
                absolute: -0.50,
                description: 'GDP growth drops 50%',
            },
            {
                type: 'unemployment_change',
                absolute: 0.50,
                description: 'Unemployment increases 50%',
            },
            {
                type: 'inflation_change',
                absolute: 0.20,
                description: 'Inflation increases 20%',
            },
            {
                type: 'fiat_confidence_change',
                absolute: -80,
                description: 'Fiat confidence drops 80 points',
            },
            {
                type: 'market_sentiment_change',
                absolute: -90,
                description: 'Market sentiment drops 90 points',
            },
            {
                type: 'fear_index_change',
                absolute: 95,
                description: 'Fear index increases 95 points',
            },
            {
                type: 'political_stability_change',
                absolute: -90,
                description: 'Political stability drops 90 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'nuclear_war_extinction',
                probability: 0.3,
                delay: { type: 'months', count: 6 },
            },
        ],
    },
    {
        id: 'nuclear_war_extinction',
        name: 'Nuclear War Extinction',
        description: 'Total nuclear war wipes out all life on Earth. The game ends immediately.',
        baseProbability: 0.001, // very unlikely to happen normally
        severity: 5,
        duration: { type: 'instant' },
        primaryEffects: [
            {
                type: 'population_change',
                absolute: -1.0,
                description: '100% of humanity destroyed',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },

    // Technology Disaster Events
    {
        id: 'grey_goo',
        name: 'Grey Goo',
        description: 'Self-replicating nanobots convert large regions into sludge, causing massive environmental and economic damage.',
        baseProbability: 0.01,
        prerequisites: ['agi'], // Requires AGI to create self-replicating nanobots
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index', 'real_estate'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.70,
                description: 'Stock markets drop 30%',
            },
            {
                type: 'gdp_change',
                absolute: -0.10,
                description: 'GDP growth drops 10%',
            },
            {
                type: 'population_change',
                absolute: -0.05,
                description: '5% of humanity lost to grey goo',
            },
            {
                type: 'market_sentiment_change',
                absolute: -50,
                description: 'Market sentiment drops 50 points',
            },
            {
                type: 'fear_index_change',
                absolute: 70,
                description: 'Fear index increases 70 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'ai_revolt',
                probability: 0.3,
                delay: { type: 'months', count: 6 },
            },
            {
                targetEvent: 'civil_unrest',
                probability: 0.4,
                delay: { type: 'months', count: 3 },
            },
        ],
    },
    {
        id: 'nuclear_meltdown',
        name: 'Major Nuclear Meltdown',
        description: 'A Chernobyl-like nuclear disaster causes widespread contamination and economic disruption.',
        baseProbability: 0.03,
        severity: 4,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index', 'real_estate'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.85,
                description: 'Stock markets drop 15%',
            },
            {
                type: 'gdp_change',
                absolute: -0.05,
                description: 'GDP growth drops 5%',
            },
            {
                type: 'population_change',
                absolute: -0.02,
                description: '2% of humanity lost to radiation',
            },
            {
                type: 'industry_tam_multiply',
                target: 'energy',
                factor: 0.70,
                description: 'Energy industry TAM decreases 30%',
            },
            {
                type: 'market_sentiment_change',
                absolute: -40,
                description: 'Market sentiment drops 40 points',
            },
            {
                type: 'fear_index_change',
                absolute: 60,
                description: 'Fear index increases 60 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'ai_revolt',
                probability: 0.2,
                delay: { type: 'months', count: 12 },
            },
            {
                targetEvent: 'civil_unrest',
                probability: 0.35,
                delay: { type: 'months', count: 6 },
            },
        ],
    },
    {
        id: 'ai_takeover',
        name: 'AI Takeover',
        description: 'An AI is given control over a major country, leading to unpredictable consequences.',
        baseProbability: 0.015,
        prerequisites: ['agi'], // Requires AGI milestone
        severity: 5,
        duration: { type: 'years', count: 3 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.75,
                description: 'Stock markets drop 25%',
            },
            {
                type: 'gdp_change',
                absolute: -0.08,
                description: 'GDP growth drops 8%',
            },
            {
                type: 'political_stability_change',
                absolute: -60,
                description: 'Political stability drops 60 points',
            },
            {
                type: 'regulatory_change',
                absolute: -0.50,
                description: 'Regulatory environment decreases 50%',
            },
            {
                type: 'market_sentiment_change',
                absolute: -55,
                description: 'Market sentiment drops 55 points',
            },
            {
                type: 'fear_index_change',
                absolute: 75,
                description: 'Fear index increases 75 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'ai_revolt',
                probability: 0.5,
                delay: { type: 'months', count: 6 },
            },
            {
                targetEvent: 'civil_unrest',
                probability: 0.45,
                delay: { type: 'months', count: 3 },
            },
        ],
    },

    // Optional Catastrophic Events
    {
        id: 'climate_catastrophe',
        name: 'Climate Catastrophe',
        description: 'Extreme weather events and sea level rise cause massive economic disruption and displacement.',
        baseProbability: 0.03,
        severity: 4,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index', 'real_estate'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.80,
                description: 'Stock markets drop 20%',
            },
            {
                type: 'gdp_change',
                absolute: -0.06,
                description: 'GDP growth drops 6%',
            },
            {
                type: 'population_change',
                absolute: -0.03,
                description: '3% of humanity lost to climate disasters',
            },
            {
                type: 'industry_tam_multiply',
                target: 'energy',
                factor: 1.3,
                description: 'Energy industry TAM increases 30% (renewable push)',
            },
            {
                type: 'market_sentiment_change',
                absolute: -35,
                description: 'Market sentiment drops 35 points',
            },
            {
                type: 'fear_index_change',
                absolute: 50,
                description: 'Fear index increases 50 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'civil_unrest',
                probability: 0.3,
                delay: { type: 'months', count: 6 },
            },
        ],
    },
    {
        id: 'asteroid_impact',
        name: 'Asteroid Impact',
        description: 'A near-Earth object collides with Earth, causing regional devastation and global economic shock.',
        baseProbability: 0.002,
        severity: 5,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.60,
                description: 'Stock markets drop 40%',
            },
            {
                type: 'gdp_change',
                absolute: -0.12,
                description: 'GDP growth drops 12%',
            },
            {
                type: 'population_change',
                absolute: -0.08,
                description: '8% of humanity lost to impact',
            },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.6,
                description: 'Defense industry TAM increases 60% (planetary defense)',
            },
            {
                type: 'market_sentiment_change',
                absolute: -70,
                description: 'Market sentiment drops 70 points',
            },
            {
                type: 'fear_index_change',
                absolute: 85,
                description: 'Fear index increases 85 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'major_war',
                probability: 0.2,
                delay: { type: 'months', count: 12 },
            },
        ],
    },
    {
        id: 'quantum_cryptography_break',
        name: 'Quantum Cryptography Break',
        description: 'Quantum computers break all existing encryption, causing financial chaos and security collapse.',
        baseProbability: 0.03,
        prerequisites: ['quantum_supremacy'], // Requires quantum supremacy
        severity: 4,
        duration: { type: 'years', count: 1 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.75,
                description: 'Stock markets drop 25%',
            },
            {
                type: 'stock_change',
                target: 'bond_index',
                factor: 0.80,
                description: 'Bond markets drop 20%',
            },
            {
                type: 'industry_tam_multiply',
                target: 'finance',
                factor: 0.60,
                description: 'Finance industry TAM decreases 40%',
            },
            {
                type: 'fiat_confidence_change',
                absolute: -25,
                description: 'Fiat confidence drops 25 points',
            },
            {
                type: 'bitcoin_adoption_change',
                absolute: 0.15,
                description: 'Bitcoin adoption increases 15% (quantum-resistant)',
            },
            {
                type: 'market_sentiment_change',
                absolute: -50,
                description: 'Market sentiment drops 50 points',
            },
            {
                type: 'fear_index_change',
                absolute: 65,
                description: 'Fear index increases 65 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'financial_crisis',
                probability: 0.4,
                delay: { type: 'months', count: 3 },
            },
        ],
    },
    {
        id: 'resource_depletion',
        name: 'Resource Depletion',
        description: 'Critical resource shortages cause economic disruption and geopolitical tensions.',
        baseProbability: 0.03,
        severity: 3,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.85,
                description: 'Stock markets drop 15%',
            },
            {
                type: 'gdp_change',
                absolute: -0.04,
                description: 'GDP growth drops 4%',
            },
            {
                type: 'inflation_change',
                absolute: 0.05,
                description: 'Inflation increases 5%',
            },
            {
                type: 'energy_cost_change',
                factor: 1.5,
                description: 'Energy costs increase 50%',
            },
            {
                type: 'market_sentiment_change',
                absolute: -30,
                description: 'Market sentiment drops 30 points',
            },
            {
                type: 'fear_index_change',
                absolute: 40,
                description: 'Fear index increases 40 points',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'major_war',
                probability: 0.2,
                delay: { type: 'months', count: 18 },
            },
            {
                targetEvent: 'civil_unrest',
                probability: 0.35,
                delay: { type: 'months', count: 6 },
            },
        ],
    },

    // Extraordinary Events
    {
        id: 'alien_collaboration',
        name: 'Alien Collaboration',
        description: 'Humanity successfully collaborates with aliens, receiving advanced technology and economic benefits.',
        baseProbability: 0.0, // Only triggered by cascade
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            {
                type: 'tech_milestone_unlock',
                target: 'warp_speed',
                description: 'Unlock warp speed technology (or energy_free if already unlocked)',
            },
            {
                type: 'gdp_change',
                absolute: 0.05,
                description: 'GDP growth increases 5%',
            },
            {
                type: 'market_sentiment_change',
                absolute: 40,
                description: 'Market sentiment increases 40 points',
            },
            {
                type: 'fear_index_change',
                absolute: -30,
                description: 'Fear index decreases 30 points',
            },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.5,
                description: 'Defense industry TAM increases 50% (space technology)',
            },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
    {
        id: 'alien_contact',
        name: 'Alien Contact',
        description: 'First contact with extraterrestrial intelligence is confirmed, causing global upheaval.',
        baseProbability: 0.003,
        severity: 5,
        duration: { type: 'years', count: 5 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'stock_change',
                factor: 0.80,
                description: 'Stock markets drop 20%',
            },
            {
                type: 'fear_index_change',
                absolute: 90,
                description: 'Fear index increases 90 points',
            },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.8,
                description: 'Defense industry TAM increases 80%',
            },
        ],
        secondaryEffects: [],
        cascadeMode: 'exclusive',
        cascadeTriggers: [
            {
                targetEvent: 'alien_collaboration',
                probability: 0.4,
                delay: { type: 'months', count: 3 },
            },
            {
                targetEvent: 'major_war',
                probability: 0.3,
                delay: { type: 'months', count: 6 },
            },
            {
                targetEvent: 'pandemic',
                probability: 0.2,
                delay: { type: 'months', count: 9 },
            },
            {
                targetEvent: 'humanity_wipeout',
                probability: 0.1,
                delay: { type: 'months', count: 12 },
            },
        ],
    },
    {
        id: 'humanity_wipeout',
        name: 'Humanity Wiped Out',
        description: 'A catastrophic event wipes out humanity. The game ends immediately.',
        baseProbability: 0.0005,
        severity: 5,
        duration: { type: 'instant' },
        primaryEffects: [],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
];
