import type { BlackSwanEvent } from '../../types';
import { SINGULARITY_LOG_EVENT_IDS } from './singularityLogEventIds';

const [SINGULARITY_NEAR_ID, SINGULARITY_ID] = SINGULARITY_LOG_EVENT_IDS;

export const EXTRAORDINARY_EVENTS: BlackSwanEvent[] = [
    {
        id: 'alien_collaboration',
        name: 'Alien Collaboration',
        description:
            'Humanity successfully collaborates with aliens, receiving advanced technology and economic benefits.',
        baseProbability: 0.0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            {
                type: 'tech_milestone_unlock',
                target: 'warp_speed',
                description: 'Unlock warp speed technology (or energy_free if already unlocked)'
            },
            { type: 'gdp_change', absolute: 0.05, description: 'GDP growth increases 5%' },
            { type: 'market_sentiment_change', absolute: 40, description: 'Market sentiment increases 40 points' },
            { type: 'fear_index_change', absolute: -30, description: 'Fear index decreases 30 points' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.5,
                description: 'Defense industry TAM increases 50% (space technology)'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
        id: 'alien_contact',
        name: 'Alien Contact',
        description: 'First contact with extraterrestrial intelligence is confirmed, causing global upheaval.',
        baseProbability: 0.004,
        prerequisites: ['orbital_datacenters'],
        severity: 5,
        duration: { type: 'years', count: 5 },
        assetsAffected: ['stock_index'],
        probabilityModifiersFromPolicy: [
            { decisionId: 'broadcast_presence', outcome: 'no', multiplier: 0.25 },
            { decisionId: 'broadcast_presence', outcome: 'yes', multiplier: 4 },
            { decisionId: 'terraforming', outcome: 'yes', multiplier: 1.4 },
            { decisionId: 'celestial_ownership', outcome: 'yes', multiplier: 1.3 }
        ],
        primaryEffects: [
            { type: 'stock_change', factor: 0.8, description: 'Stock markets drop 20%' },
            { type: 'fear_index_change', absolute: 90, description: 'Fear index increases 90 points' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.8,
                description: 'Defense industry TAM increases 80%'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.93,
                description: 'Global shock and reallocation to defense and messaging slow civilian science'
            }
        ],
        secondaryEffects: [],
        cascadeMode: 'exclusive',
        cascadeTriggers: [
            {
                targetEvent: 'alien_collaboration',
                probability: 0.3,
                delay: { type: 'months', count: 3 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'human_sanctity', outcome: 'yes', multiplier: 0.88 },
                    { decisionId: 'protect_microbial_life', outcome: 'no', multiplier: 0.9 }
                ]
            },
            {
                targetEvent: 'benign_aliens_share_knowledge',
                probability: 0.14,
                delay: { type: 'months', count: 3 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'human_sanctity', outcome: 'no', multiplier: 1.2 },
                    { decisionId: 'protect_microbial_life', outcome: 'yes', multiplier: 1.25 }
                ]
            },
            { targetEvent: 'refugee_crisis', probability: 0.16, delay: { type: 'months', count: 9 } },
            {
                targetEvent: 'alien_war',
                probability: 0.26,
                delay: { type: 'months', count: 6 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'human_sanctity', outcome: 'yes', multiplier: 1.22 },
                    { decisionId: 'protect_microbial_life', outcome: 'no', multiplier: 1.18 }
                ]
            },
            {
                targetEvent: 'dangerous_aliens_destroy_humanity',
                probability: 0.08,
                delay: { type: 'months', count: 5 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'human_sanctity', outcome: 'no', multiplier: 1.95 },
                    { decisionId: 'protect_microbial_life', outcome: 'yes', multiplier: 1.75 }
                ]
            },
            {
                targetEvent: 'preemptive_alien_strike',
                probability: 0.08,
                delay: { type: 'months', count: 4 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'human_sanctity', outcome: 'yes', multiplier: 2.1 },
                    { decisionId: 'protect_microbial_life', outcome: 'no', multiplier: 1.95 }
                ]
            },
            {
                targetEvent: 'mistaken_alien_war',
                probability: 0.06,
                delay: { type: 'months', count: 7 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'human_sanctity', outcome: 'no', multiplier: 1.65 },
                    { decisionId: 'protect_microbial_life', outcome: 'no', multiplier: 1.65 }
                ]
            }
        ]
    },
    {
        id: 'alien_war',
        name: 'Alien War',
        description:
            'Full-scale conflict with the alien visitors. Humanity fights for survival against overwhelming technology.',
        baseProbability: 0,
        severity: 5,
        duration: { type: 'instant' },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.6, description: 'Stock markets drop 40%' },
            { type: 'fear_index_change', absolute: 80, description: 'Fear index increases 80 points' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 2.0,
                description: 'Defense industry TAM doubles during wartime mobilization'
            }
        ],
        secondaryEffects: [],
        cascadeMode: 'exclusive',
        cascadeTriggers: [
            { targetEvent: 'humanity_wipeout', probability: 0.8, delay: { type: 'months', count: 12 } },
            { targetEvent: 'defeat_aliens', probability: 0.2, delay: { type: 'months', count: 18 } }
        ]
    },
    {
        id: 'defeat_aliens',
        name: 'Defeat the Aliens',
        description:
            'Against the odds, humanity prevails. Captured alien technology accelerates our advancement by decades.',
        baseProbability: 0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            {
                type: 'tech_milestone_unlock',
                target: 'warp_speed',
                description: 'Unlock warp speed technology (or energy_free if already unlocked)'
            },
            { type: 'gdp_change', absolute: 0.05, description: 'GDP growth increases 5%' },
            { type: 'market_sentiment_change', absolute: 40, description: 'Market sentiment increases 40 points' },
            { type: 'fear_index_change', absolute: -30, description: 'Fear index decreases 30 points' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.5,
                description: 'Defense industry TAM increases 50% (reverse-engineered alien tech)'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        isGood: true
    },
    {
        id: 'humanity_wipeout',
        name: 'Humanity Wiped Out',
        description: 'A catastrophic event wipes out humanity. The game ends immediately.',
        baseProbability: 0.0001,
        severity: 5,
        duration: { type: 'instant' },
        primaryEffects: [],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
        id: 'gold_transmutation',
        name: 'Gold Transmutation',
        description:
            'Lab production of gold using particle accelerators has become cheaper than mining. Post-ASI optimization of the process has crossed the threshold: the price of gold drops 90% and does not recover.',
        baseProbability: 0.03,
        prerequisites: ['asi'],
        severity: 3,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'asset_price_change', target: 'gold', factor: 0.1, description: 'Gold price drops 90%' },
            {
                type: 'gold_baseline_to_current',
                description: 'Gold baseline set to new price so it does not recover'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
        id: SINGULARITY_NEAR_ID,
        name: 'Approaching the Singularity',
        description:
            'The world is quickly approaching the technological singularity. Transformative change is imminent; the horizon of predictability is closing.',
        baseProbability: 0,
        prerequisites: ['singularity'],
        severity: 3,
        duration: { type: 'instant' },
        primaryEffects: [],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: SINGULARITY_ID, probability: 1, delay: { type: 'weeks', count: 6 } }],
        isGood: true
    },
    {
        id: SINGULARITY_ID,
        name: 'The Singularity',
        description:
            'The technological singularity has been reached! The game is over — what comes next is beyond prediction.',
        baseProbability: 0,
        prerequisites: ['singularity'],
        severity: 3,
        duration: { type: 'instant' },
        primaryEffects: [],
        secondaryEffects: [],
        cascadeTriggers: [],
        isGood: true
    }
];
