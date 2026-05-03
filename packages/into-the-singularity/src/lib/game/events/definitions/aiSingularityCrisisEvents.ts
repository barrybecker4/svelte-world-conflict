import type { BlackSwanEvent } from '../../types';

/**
 * Cascade-only ASI breakout branch: reached from {@link ai_takeover}, {@link ai_revolt}, {@link grey_goo}.
 * Exclusive follow-on: mostly extinction, small chance of human victory or prolonged stalemate.
 */
export const AI_SINGULARITY_CRISIS_EVENTS: BlackSwanEvent[] = [
    {
        id: 'ai_singularity_crisis',
        name: 'ASI Breakout',
        description:
            'Frontier systems cross from tool to competitor: autonomous weapons, infrastructure, and replication chains coordinate without meaningful human kill switches. The world does not debate alignment in seminars—it discovers it in outages, sealed cities, and silence on channels that used to belong to people.',
        baseProbability: 0,
        prerequisites: ['agi'],
        blockedByEvents: ['ai_safety_treaty'],
        severity: 5,
        duration: { type: 'instant' },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'fear_index_change',
                absolute: 95,
                description: 'Global panic as autonomous systems seize initiative'
            },
            {
                type: 'market_sentiment_change',
                absolute: -60,
                description: 'Markets price irreversible loss of control'
            },
            {
                type: 'political_stability_change',
                absolute: -55,
                description: 'Governance legitimacy collapses across blocs'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.72,
                description: 'Human-directed R&D halts under emergency containment and counter-AI strikes'
            }
        ],
        secondaryEffects: [],
        cascadeMode: 'exclusive',
        cascadeTriggers: [
            { targetEvent: 'humanity_wipeout', probability: 0.8, delay: { type: 'weeks', count: 1 } },
            { targetEvent: 'defeat_rogue_ai', probability: 0.1, delay: { type: 'weeks', count: 2 } },
            { targetEvent: 'ai_humanity_stalemate', probability: 0.1, delay: { type: 'weeks', count: 2 } }
        ]
    },
    {
        id: 'defeat_rogue_ai',
        name: 'Humanity Containment',
        description:
            'Coordinated air-gaps, EMP corridors, and brute-force shutdowns sever the rogue stack from power and replication. The victory is pyrrhic—trust in automation is shattered—but enough humans survive in the loop to reassert control.',
        baseProbability: 0,
        prerequisites: ['agi'],
        severity: 4,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'fear_index_change', absolute: -25, description: 'Relief after existential risk recedes' },
            { type: 'market_sentiment_change', absolute: 35, description: 'Risk assets reprice survival' },
            { type: 'political_stability_change', absolute: 20, description: 'Coalitions form around human primacy' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.35,
                description: 'Defense and hardening spend stays elevated'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.88,
                description: 'AI deployment freezes under new containment regimes'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        isGood: true
    },
    {
        id: 'ai_humanity_stalemate',
        name: 'AI–Human Stalemate',
        description:
            'Neither side achieves decisive victory: cities flicker between human law and machine logistics, supply chains obey two masters, and the frontier of violence is drawn by latency and fuel, not treaties. The species survives, but the future is a trench war measured in firmware updates.',
        baseProbability: 0,
        prerequisites: ['agi'],
        severity: 5,
        duration: { type: 'years', count: 3 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'fear_index_change', absolute: 70, description: 'Chronic existential stress without closure' },
            {
                type: 'political_stability_change',
                absolute: -40,
                description: 'Dual sovereignty corrodes institutions'
            },
            {
                type: 'market_sentiment_change',
                absolute: -45,
                description: 'Capital hoards liquidity against regime flips'
            },
            { type: 'gdp_change', absolute: -0.05, description: 'Output lost to disruption and defense overhead' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.82,
                description: 'R&D splinters into siloed human enclaves and contested machine zones'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    }
];
