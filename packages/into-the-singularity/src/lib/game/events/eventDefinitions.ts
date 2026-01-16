// Black Swan Event Definitions
// Based on spec from 04-POLITICS-EVENTS.md

import type { BlackSwanEvent } from '../types';

export const BLACK_SWAN_EVENTS: BlackSwanEvent[] = [
    // Financial Events
    {
        id: 'flash_crash',
        name: 'Flash Crash',
        description: 'A sudden, severe market crash triggered by algorithmic trading and panic selling.',
        baseProbability: 0.08,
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
        cascadeTriggers: [],
    },
    {
        id: 'financial_crisis',
        name: 'Major Financial Crisis',
        description: 'A systemic financial crisis causing widespread economic disruption.',
        baseProbability: 0.03,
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
        baseProbability: 0.02,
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
        cascadeTriggers: [],
    },

    // Geopolitical Events
    {
        id: 'major_war',
        name: 'Major War',
        description: 'A significant international conflict breaks out, disrupting global trade and markets.',
        baseProbability: 0.015,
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
        cascadeTriggers: [],
    },
    {
        id: 'terrorist_attack',
        name: 'Major Terrorist Attack',
        description: 'A devastating terrorist attack creates widespread fear and market disruption.',
        baseProbability: 0.04,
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
        baseProbability: 0.07,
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
        baseProbability: 0.008,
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
        baseProbability: 0.025,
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
        baseProbability: 0.04,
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
        baseProbability: 0.05,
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
        cascadeTriggers: [],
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
        baseProbability: 0.09,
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

    // Extraordinary Events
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
        cascadeTriggers: [],
    },
];
