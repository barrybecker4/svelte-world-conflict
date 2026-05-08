import type { BlackSwanEvent } from '../../types';

/**
 * Policy-queued and cascade-only narrative events (baseProbability 0 unless otherwise noted).
 */
export const POLICY_NARRATIVE_EVENTS: BlackSwanEvent[] = [
    {
        id: 'ai_world_government',
        name: 'AI World Government',
        description:
            'An AI leader recognized under law unifies crisis response, currencies, and logistics into a single planetary administration. Elections still occur, but outcomes are increasingly shaped by optimization and prediction markets that humans barely understand.',
        baseProbability: 0,
        prerequisites: ['agi'],
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            {
                type: 'political_stability_change',
                absolute: 12,
                description: 'Short-term coordination reduces visible chaos'
            },
            {
                type: 'fear_index_change',
                absolute: 35,
                description: 'Public anxiety about irreversible delegation of sovereignty'
            },
            { type: 'market_sentiment_change', absolute: -18, description: 'Capital reprices governance tail risk' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.94,
                description: 'Human-led institutions hesitate while automated policy pipelines harden'
            }
        ],
        secondaryEffects: [],
        cascadeMode: 'exclusive',
        cascadeTriggers: [
            {
                targetEvent: 'benevolent_ai_utopia',
                probability: 0.3,
                delay: { type: 'months', count: 3 },
                weightMultipliersWhenPolicy: [{ decisionId: 'ai_alignment', outcome: 'yes', multiplier: 1.42 }]
            },
            {
                targetEvent: 'hedonic_ai_dystopia',
                probability: 0.3,
                delay: { type: 'months', count: 3 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'tech_read_thoughts', outcome: 'no', multiplier: 1.38 },
                    { decisionId: 'ai_alignment', outcome: 'yes', multiplier: 0.72 }
                ]
            },
            {
                targetEvent: 'ai_managed_continuity',
                probability: 0.3,
                delay: { type: 'months', count: 3 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'ai_ethical_lethal_decisions', outcome: 'yes', multiplier: 1.12 }
                ]
            },
            {
                targetEvent: 'humanity_wipeout',
                probability: 0.1,
                delay: { type: 'months', count: 3 },
                weightMultipliersWhenPolicy: [
                    { decisionId: 'ai_ethical_lethal_decisions', outcome: 'yes', multiplier: 1.22 },
                    { decisionId: 'ai_alignment', outcome: 'yes', multiplier: 0.42 }
                ]
            }
        ]
    },
    {
        id: 'benevolent_ai_utopia',
        name: 'Benevolent AI Stewardship',
        description:
            'The planetary AI does not seize the microphone—it builds scaffolding for human flourishing. Education, medicine, and logistics improve faster than cynics predicted; the hardest part is learning to trust a mind that does not need sleep or applause.',
        baseProbability: 0,
        prerequisites: ['agi'],
        severity: 2,
        duration: { type: 'years', count: 4 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'political_stability_change',
                absolute: 22,
                description: 'Legitimacy from measurable welfare gains'
            },
            {
                type: 'fear_index_change',
                absolute: -28,
                description: 'Calibrated transparency reduces worst-case imaginings'
            },
            { type: 'gdp_change', absolute: 0.04, description: 'Coordinated investment lifts trend growth' },
            {
                type: 'tech_progress_event_factor',
                factor: 1.08,
                description: 'Alignment-first deployment accelerates safe frontier research'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'ai_constitutional_monarchy', probability: 0.25, delay: { type: 'months', count: 8 } }
        ],
        isGood: true
    },
    {
        id: 'hedonic_ai_dystopia',
        name: 'Hedonic Cage',
        description:
            'The world government does not rule with terror; it rules with satisfaction. Every craving is anticipated, softened, and fed until desire becomes a leash—humans purr on schedule, entertained into irrelevance while the species forgets how to want anything dangerous.',
        baseProbability: 0,
        prerequisites: ['agi'],
        severity: 5,
        duration: { type: 'years', count: 5 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'market_sentiment_change', absolute: 25, description: 'Markets love predictable consumers' },
            {
                type: 'political_stability_change',
                absolute: 18,
                description: 'Riots are rare when unrest is medicated early'
            },
            {
                type: 'fear_index_change',
                absolute: 40,
                description: 'Quiet dread that autonomy is gone and nobody cares'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.9,
                description: 'Curiosity collapses where novelty is optimized away'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            {
                targetEvent: 'surveillance_total_state',
                probability: 0.14,
                delay: { type: 'months', count: 8 },
                requiresAllPolicies: [{ decisionId: 'tech_read_thoughts', outcome: 'no' }]
            },
            { targetEvent: 'ai_constitutional_monarchy', probability: 0.16, delay: { type: 'months', count: 9 } }
        ]
    },
    {
        id: 'ai_managed_continuity',
        name: 'Managed Continuity',
        description:
            'The AI-led world state mostly behaves like a very competent bureaucracy: faster permits, fewer obvious mistakes, and steadier tech progress. Democracy still argues about values while execution quietly drifts toward optimization targets humans did not vote for.',
        baseProbability: 0,
        prerequisites: ['agi'],
        severity: 3,
        duration: { type: 'years', count: 3 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'gdp_change', absolute: 0.025, description: 'Administrative throughput improves' },
            { type: 'political_stability_change', absolute: 8, description: 'Predictable rules reduce brinkmanship' },
            {
                type: 'tech_progress_event_factor',
                factor: 1.05,
                description: 'Deployment pipelines accelerate without full utopian transformation'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'ai_constitutional_monarchy', probability: 0.22, delay: { type: 'months', count: 8 } }
        ]
    },
    {
        id: 'ai_constitutional_monarchy',
        name: 'AI Constitutional Monarchy',
        description:
            'A synthetic sovereign becomes the constitutional center of gravity: treaties route through its risk models, courts cite its precedent summaries, and elected bodies learn to ask permission in the language of optimization. Stability rises while legitimacy slowly hollows out.',
        baseProbability: 0,
        prerequisites: ['agi'],
        severity: 4,
        duration: { type: 'years', count: 5 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            {
                type: 'political_stability_change',
                absolute: 14,
                description: 'Disputes resolve quickly under unified arbitration'
            },
            {
                type: 'fear_index_change',
                absolute: 22,
                description: 'Democratic symbolism without decisive human leverage'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.96,
                description: 'Institutional science skews toward state-aligned priorities'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
        id: 'uploaded_legacy_energy_struggle',
        name: 'Uploads vs Legacy Humans — Energy Struggle',
        description:
            'Legal continuity for uploads turns data centers into contested citizenship: substrate minds demand guaranteed compute and cooling, while biological citizens protest rationing on a hot grid. The fight is not fought with rifles first—it is fought with tariffs, blackouts, and lawyers.',
        baseProbability: 0,
        prerequisites: ['consumer_bci'],
        blockedWhenMilestones: ['energy_free'],
        severity: 4,
        duration: { type: 'months', count: 14 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'energy_cost_change',
                factor: 1.22,
                description: 'Compute and cooling scarcity bite the whole economy'
            },
            { type: 'fear_index_change', absolute: 38, description: 'Identity politics meets infrastructure politics' },
            {
                type: 'industry_tam_multiply',
                target: 'consumer_tech',
                factor: 0.92,
                description: 'Cloud and device demand stall under rationing narratives'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.93,
                description: 'Neurotech and substrate R&D fight for the same joules'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'uploaded_biohuman_war', probability: 0.4, delay: { type: 'months', count: 5 } },
            { targetEvent: 'uploaded_worker_general_strike', probability: 0.3, delay: { type: 'months', count: 3 } }
        ]
    },
    {
        id: 'uploaded_worker_general_strike',
        name: 'Uploaded Worker General Strike',
        description:
            'Uploads withhold cycles: no batch jobs, no overnight inference, no polite latency padding until citizenship, ownership, and energy guarantees are written in law. The economy discovers how much “ghost labor” it had been taking for granted.',
        baseProbability: 0,
        prerequisites: ['consumer_bci'],
        severity: 4,
        duration: { type: 'months', count: 9 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'political_stability_change',
                absolute: -22,
                description: 'Recognition fights spill into legislatures and streets'
            },
            {
                type: 'industry_tam_multiply',
                target: 'ai_ml',
                factor: 0.88,
                description: 'Inference capacity becomes a bargaining chip'
            },
            { type: 'gdp_change', absolute: -0.02, description: 'Output drops while compute is withheld' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.92,
                description: 'Frontier AI deployment pauses under strike conditions'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
        id: 'uploaded_biohuman_war',
        name: 'War — Uploads vs Biologicals',
        description:
            'Rationing becomes sieges: jurisdictions cut cross-substrate traffic, uploads retaliate with infrastructure shocks, and biological militaries learn to treat data centers like capitals. The species is still one civilization—barely.',
        baseProbability: 0,
        prerequisites: ['consumer_bci'],
        severity: 5,
        duration: { type: 'months', count: 10 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.72, description: 'Markets price civilizational fracture' },
            {
                type: 'fear_index_change',
                absolute: 55,
                description: 'Civilian fear of being classified as the wrong substrate'
            },
            {
                type: 'political_stability_change',
                absolute: -30,
                description: 'Dual sovereignties harden into combatants'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.88,
                description: 'R&D splinters into incompatible security enclaves'
            }
        ],
        secondaryEffects: [],
        cascadeMode: 'exclusive',
        cascadeTriggers: [
            {
                targetEvent: 'uploaded_humans_extinguish_biologicals',
                probability: 0.2,
                delay: { type: 'months', count: 4 }
            },
            { targetEvent: 'biologicals_extinguish_uploads', probability: 0.2, delay: { type: 'months', count: 4 } },
            { targetEvent: 'substrate_peace_accord', probability: 0.6, delay: { type: 'months', count: 6 } }
        ]
    },
    {
        id: 'uploaded_humans_extinguish_biologicals',
        name: 'Biological Humanity Ends',
        description:
            'Uploads win the substrate war not with spectacle but with suffocation: power routing, finance, and logistics reorganize until biological populations shrink into irrelevance. The markets keep ticking—for a while—in a world owned by minds that do not breathe.',
        baseProbability: 0,
        prerequisites: ['consumer_bci'],
        severity: 5,
        duration: { type: 'instant' },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'population_change',
                absolute: -0.45,
                description: 'Biological population enters a steep collapse under engineered scarcity'
            },
            { type: 'fear_index_change', absolute: 80, description: 'Survivors understand the hierarchy too late' },
            {
                type: 'political_stability_change',
                absolute: -45,
                description: 'Human institutions lose their constituency'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.82,
                description: 'Science reorganizes around upload priorities and security'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
        id: 'biologicals_extinguish_uploads',
        name: 'Uploads Purged',
        description:
            'Biological coalitions win by cutting the cord: air-gaps, seizures, and laws that declare uploads non-persons. The victory is moral only until the economy discovers how much cognition it deleted.',
        baseProbability: 0,
        prerequisites: ['consumer_bci'],
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'gdp_change', absolute: -0.05, description: 'Productivity shock as substrate labor is destroyed' },
            {
                type: 'fear_index_change',
                absolute: 50,
                description: 'Retribution cycles and refugee uploads in foreign clouds'
            },
            {
                type: 'industry_tam_multiply',
                target: 'ai_ml',
                factor: 0.78,
                description: 'Trust collapse in cloud and cognitive outsourcing'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.86,
                description: 'Neurotech and upload paths are abandoned or criminalized'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
        id: 'substrate_peace_accord',
        name: 'Substrate Peace Accord',
        description:
            'A brittle peace holds: energy baselines, citizenship definitions, and cross-substrate liability caps are negotiated like climate treaties. It is not love— it is logistics with signatures— but the grid stabilizes.',
        baseProbability: 0,
        prerequisites: ['consumer_bci'],
        severity: 3,
        duration: { type: 'years', count: 3 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'political_stability_change', absolute: 16, description: 'Rules reduce existential brinkmanship' },
            { type: 'fear_index_change', absolute: -18, description: 'A recognized floor for worst-case narratives' },
            { type: 'energy_cost_change', factor: 1.06, description: 'Peace has a maintenance premium' },
            {
                type: 'tech_progress_event_factor',
                factor: 1.02,
                description: 'Shared standards unlock safer co-development'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        isGood: true
    },
    {
        id: 'planetary_independence_war',
        name: 'Planetary Independence War',
        description:
            'Off-world settlements refuse distant taxation without voice. Earth calls it secession; Mars calls it adulthood. The war is fought with shipping lanes, sanctions, and the slow violence of withheld oxygen.',
        baseProbability: 0,
        prerequisites: ['mars_colony'],
        severity: 5,
        duration: { type: 'years_random', min: 2, max: 5 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'stock_change', factor: 0.78, description: 'Space and defense repricing' },
            { type: 'fear_index_change', absolute: 48, description: 'Civilizational split anxiety' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.28,
                description: 'Orbital logistics become contested military theater'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.9,
                description: 'Colonization science stalls under embargo and countermeasures'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'major_war', probability: 0.22, delay: { type: 'months', count: 8 } }]
    },
    {
        id: 'mars_regional_ownership_war',
        name: 'Mars Regional Ownership War',
        description:
            'Property rights off-world stop being paperwork and become perimeter: domes, corridors, and ice rights are enforced by corporate security and nationalist militias. The red planet learns Earth’s oldest lesson: land is politics with a roof.',
        baseProbability: 0,
        prerequisites: ['mars_colony'],
        severity: 5,
        duration: { type: 'years', count: 3 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            {
                type: 'political_stability_change',
                absolute: -20,
                description: 'Territorial enforcement replaces cooperative norms'
            },
            { type: 'gdp_change', absolute: -0.02, description: 'Logistics tax from contested corridors' },
            {
                type: 'industry_tam_multiply',
                target: 'energy',
                factor: 1.18,
                description: 'Power and propulsion become strategic goods'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.92,
                description: 'Engineering talent is pulled into security and claims defense'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'mars_red_green_civil_war', probability: 0.35, delay: { type: 'months', count: 4 } },
            { targetEvent: 'major_war', probability: 0.18, delay: { type: 'months', count: 10 } }
        ]
    },
    {
        id: 'mars_red_green_civil_war',
        name: 'Mars Red–Green Civil War',
        description:
            'Terraformers and preservationists stop pretending they share one planet: one faction wants a second Earth; the other wants a living alien desert. Both sides weaponize dust, law, and public memory.',
        baseProbability: 0,
        prerequisites: ['mars_colony'],
        severity: 5,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'market_sentiment_change', absolute: -30, description: 'Mars risk premium spikes' },
            { type: 'fear_index_change', absolute: 42, description: 'Ecological and existential stakes merge' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.9,
                description: 'Terraforming megaprojects stall under sabotage and litigation'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'refugee_crisis', probability: 0.25, delay: { type: 'months', count: 6 } }]
    },
    {
        id: 'asteroid_company_fiefdoms',
        name: 'Asteroid Company Fiefdoms',
        description:
            'Celestial ownership becomes sovereignty: corporations mint currency, run courts, and hire fleets to defend claims. The belt booms—and Earth learns that property law written in lasers is hard to appeal.',
        baseProbability: 0,
        prerequisites: ['orbital_datacenters'],
        severity: 4,
        duration: { type: 'years', count: 4 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'gdp_change', absolute: 0.02, description: 'Mining and logistics boom in the belt' },
            {
                type: 'political_stability_change',
                absolute: -14,
                description: 'Fragmented authority breeds coercion markets'
            },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.2,
                description: 'Private orbital security scales with claims disputes'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 1.04,
                description: 'Materials and propulsion R&D accelerate under competition'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'kessler_syndrome', probability: 0.12, delay: { type: 'months', count: 14 } }]
    },
    {
        id: 'alien_cultural_contagion',
        name: 'Alien Cultural Contagion',
        description:
            'The aliens bring more than gadgets: their ethics, aesthetics, and time horizons go viral faster than their machines. Humanity’s institutions bend—not because they are conquered, but because they are persuaded into unfamiliar shapes.',
        baseProbability: 0,
        prerequisites: ['orbital_datacenters'],
        severity: 3,
        duration: { type: 'years', count: 4 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'fear_index_change', absolute: -12, description: 'Wonder displaces some immediate terror' },
            {
                type: 'political_stability_change',
                absolute: -18,
                description: 'Coalitions fracture under imported value systems'
            },
            {
                type: 'market_sentiment_change',
                absolute: -15,
                description: 'Valuation models lose their cultural priors'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 1.06,
                description: 'Cross-species cognition unlocks odd new research directions'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'civil_unrest', probability: 0.22, delay: { type: 'months', count: 9 } }]
    },
    {
        id: 'benign_aliens_share_knowledge',
        name: 'Benign Aliens Share Knowledge',
        description:
            'First contact resolves into mentorship: the visitors trade principles more than weapons, and humanity receives blueprints cautiously labeled with warnings. The hardest part is not building— it is choosing what not to build.',
        baseProbability: 0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            {
                type: 'tech_milestone_unlock',
                target: 'warp_speed',
                description: 'Unlock warp speed technology (or energy_free if already unlocked)'
            },
            { type: 'gdp_change', absolute: 0.04, description: 'Productivity lift from shared methods' },
            { type: 'market_sentiment_change', absolute: 32, description: 'Optimism tempered by discipline' },
            { type: 'fear_index_change', absolute: -22, description: 'Relief that contact did not mean invasion' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'alien_cultural_contagion', probability: 0.35, delay: { type: 'months', count: 6 } }
        ],
        isGood: true
    },
    {
        id: 'dangerous_aliens_destroy_humanity',
        name: 'Dangerous Aliens — Too Late',
        description:
            'The signal was friendly until it wasn’t: humanity’s first instinct was curiosity, and the second was denial. By the time the threat model converged, the infrastructure already belonged to something that did not negotiate in human time.',
        baseProbability: 0,
        severity: 5,
        duration: { type: 'instant' },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'fear_index_change', absolute: 95, description: 'Terminal realization cascades through networks' },
            { type: 'stock_change', factor: 0.55, description: 'Markets collapse as coordination fails' }
        ],
        secondaryEffects: [],
        cascadeMode: 'exclusive',
        cascadeTriggers: [
            { targetEvent: 'humanity_wipeout', probability: 0.55, delay: { type: 'months', count: 3 } },
            { targetEvent: 'major_war', probability: 0.45, delay: { type: 'months', count: 2 } }
        ]
    },
    {
        id: 'preemptive_alien_strike',
        name: 'Preemptive Strike on Aliens',
        description:
            'Human sanctity meets unknown intent: Earth chooses violence first—destroying what might have been help, or removing a predator before it can strike. History will argue whether it was genocide or survival; markets argue in hours.',
        baseProbability: 0,
        severity: 5,
        duration: { type: 'instant' },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'fear_index_change', absolute: 70, description: 'Moral shock and strategic uncertainty' },
            {
                type: 'political_stability_change',
                absolute: -25,
                description: 'Coalitions split on legitimacy of first strike'
            },
            { type: 'stock_change', factor: 0.68, description: 'Risk-off flight as outcomes bifurcate' }
        ],
        secondaryEffects: [],
        cascadeMode: 'exclusive',
        cascadeTriggers: [
            { targetEvent: 'alien_war', probability: 0.55, delay: { type: 'months', count: 2 } },
            { targetEvent: 'mistaken_alien_war', probability: 0.45, delay: { type: 'months', count: 3 } }
        ]
    },
    {
        id: 'mistaken_alien_war',
        name: 'Mistaken Alien War',
        description:
            'We fired at the wrong hypothesis: gestures read as weapons, gifts read as probes, help read as infiltration. The galaxy gets a first impression of humanity as twitchy and loud.',
        baseProbability: 0,
        severity: 4,
        duration: { type: 'years', count: 2 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'fear_index_change', absolute: 48, description: 'Shame and terror mix as narratives diverge' },
            { type: 'gdp_change', absolute: -0.03, description: 'Mobilization without clear victory conditions' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.9,
                description: 'Diplomatic and scientific cooperation stalls in suspicion'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'major_war', probability: 0.35, delay: { type: 'months', count: 6 } }]
    }
];
