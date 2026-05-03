import type { BlackSwanEvent } from '../../types';

/**
 * Dystopian cascade outcomes: mostly cascade-only; CBDC chain blocked once a Bitcoin standard exists.
 * Policy shapes odds via {@link BlackSwanEvent.probabilityModifiersFromPolicy} and context multipliers.
 */
export const DYSTOPIA_CASCADE_EVENTS: BlackSwanEvent[] = [
    {
        id: 'cbdc_social_credit_mesh',
        name: 'Social Credit Wired to CBDC',
        description:
            'National CBDC ledgers are fused with behavioral scoring: payment speed, limits, and even access to rail depend on trust scores. Dissent becomes expensive in milliseconds—accounts throttle, then freeze—while compliant spending unlocks perks. Privacy dies in plain sight; cash and bearer instruments are hunted as sabotage.',
        baseProbability: 0,
        requiredOccurredEvents: ['global_cbdc_launch'],
        blockedByEvents: ['bitcoin_standard'],
        severity: 4,
        duration: { type: 'years', count: 5 },
        assetsAffected: ['stock_index', 'bitcoin'],
        primaryEffects: [
            {
                type: 'political_stability_change',
                absolute: 15,
                description: 'Surface “order” masks fear-driven compliance'
            },
            { type: 'fiat_confidence_change', absolute: 6, description: 'State money reads as “modern” to many' },
            {
                type: 'bitcoin_adoption_change',
                absolute: -3,
                description: 'Parallel rails treated as hostile to the score'
            },
            { type: 'fear_index_change', absolute: 35, description: 'Citizens self-censor to keep wallets alive' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.94,
                description: 'Researchers avoid sensitive topics that could crater scores and salaries'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'authoritarian_rise', probability: 0.22, delay: { type: 'months', count: 9 } }]
    },
    {
        id: 'cbdc_expiring_wallets',
        name: 'Expiring Money',
        description:
            'CBDC balances decay on a clock: unspent units evaporate to “stimulate velocity.” Savers are declared enemies of growth; holding is taxed in time. The poor race to spend before deletion; the state prints urgency. It is engineered inflation without the old printing press—just code and deadlines.',
        baseProbability: 0,
        requiredOccurredEvents: ['global_cbdc_launch'],
        blockedByEvents: ['bitcoin_standard'],
        severity: 4,
        duration: { type: 'years', count: 3 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            { type: 'inflation_change', absolute: 0.04, description: 'Forced velocity reads as hotter price level' },
            { type: 'market_sentiment_change', absolute: -2, description: 'Households hate the treadmill' },
            { type: 'fiat_confidence_change', absolute: -7, description: 'Trust in money-as-store-of-value collapses' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.96,
                description: 'Long-horizon investment starves under spend-or-lose rules'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'civil_unrest', probability: 0.25, delay: { type: 'months', count: 6 } }]
    },
    {
        id: 'cbdc_merchant_category_locks',
        name: 'Purpose-Locked Spending',
        description:
            'CBDC units are tagged: this balance may pay rent but not political donations; this bucket buys food, not travel; “misuse” reverses in settlement. The state routes desire at the transaction layer. Black markets claw back crude workarounds, but the default world is permissioned consumption—freedom priced as compliance.',
        baseProbability: 0,
        requiredOccurredEvents: ['global_cbdc_launch'],
        blockedByEvents: ['bitcoin_standard'],
        severity: 4,
        duration: { type: 'years', count: 4 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'regulatory_change', absolute: 0.22, description: 'Every checkout becomes a policy checkpoint' },
            { type: 'gdp_change', absolute: -0.02, description: 'Friction and misallocation drag output' },
            {
                type: 'bitcoin_adoption_change',
                absolute: 3,
                description: 'Some flee to anything not programmable by fiat law'
            },
            {
                type: 'industry_tam_multiply',
                target: 'consumer_tech',
                factor: 0.92,
                description: 'Permissioned spend rails hit discretionary retail and device refresh cycles'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.95,
                description: 'Innovation skews toward surveillance and compliance tech'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
        id: 'china_leads_asi_race',
        name: 'China Seizes the ASI Lead',
        description:
            'Western democracies throttled frontier AI in the name of safety—export controls, alignment pauses, and liability moats stacked high. Beijing moved anyway: scaled fabs, data, and willingness to absorb accidents. The gap hardened into leadership: the world’s most capable autonomous systems are trained, deployed, and iterated where caution was cast as weakness. The AI race did not pause; it relocated.',
        baseProbability: 0.0065,
        prerequisites: ['asi'],
        severity: 5,
        duration: { type: 'years', count: 4 },
        assetsAffected: ['stock_index', 'bond_index'],
        probabilityModifiersFromPolicy: [
            { decisionId: 'ai_global_limits', outcome: 'yes', multiplier: 2.35 },
            { decisionId: 'ai_alignment', outcome: 'yes', multiplier: 1.95 }
        ],
        primaryEffects: [
            {
                type: 'political_stability_change',
                absolute: -18,
                description: 'Alliances strain under a unipolar AI stack'
            },
            { type: 'fear_index_change', absolute: 40, description: 'Rivals price coercion and opaque failure modes' },
            {
                type: 'industry_tam_multiply',
                target: 'defense',
                factor: 1.22,
                description: 'ASI leadership reframes deterrence and arms spending'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.93,
                description: 'Fragmented standards and distrust slow open Western R&D'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'major_war', probability: 0.18, delay: { type: 'months', count: 14 } },
            { targetEvent: 'authoritarian_rise', probability: 0.2, delay: { type: 'months', count: 10 } },
            { targetEvent: 'ai_takeover', probability: 0.2, delay: { type: 'months', count: 8 } },
            { targetEvent: 'surveillance_total_state', probability: 0.2, delay: { type: 'months', count: 7 } },
            { targetEvent: 'ai_emergency_powers', probability: 0.1, delay: { type: 'months', count: 5 } }
        ]
    },
    {
        id: 'surveillance_total_state',
        name: 'Total Surveillance',
        description:
            'Cameras, comms metadata, purchases, and biometrics merge into a single searchable present: the state knows where you were, what you said, and who you funded. Trials become optional when confessions are cheap to manufacture; defense is a joke told in whispers. The panopticon is not metaphor—it is infrastructure billing by the terabyte.',
        baseProbability: 0,
        severity: 5,
        duration: { type: 'years', count: 6 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'political_stability_change', absolute: 10, description: 'Iron fist reduces visible unrest' },
            { type: 'fear_index_change', absolute: 45, description: 'Everyone learns the cost of being seen' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.92,
                description: 'Science hollows out where inquiry is dangerous'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'political_opposition_purge', probability: 0.35, delay: { type: 'months', count: 8 } },
            { targetEvent: 'ai_emergency_powers', probability: 0.1, delay: { type: 'months', count: 4 } }
        ]
    },
    {
        id: 'ai_emergency_powers',
        name: 'AI Emergency Powers',
        description:
            'A “temporary” algorithm is deputized to suspend accounts, reroute logistics, and rewrite regulations faster than legislatures convene. The emergency never ends—it just gets versioned. Humans sign the rubber stamps; models choose the defaults.',
        baseProbability: 0,
        severity: 4,
        duration: { type: 'months', count: 10 },
        assetsAffected: ['stock_index'],
        primaryEffects: [
            { type: 'fear_index_change', absolute: 38, description: 'Fear spikes as law becomes opaque automation' },
            {
                type: 'political_stability_change',
                absolute: -22,
                description: 'Legitimacy frays where votes do not match outcomes'
            },
            {
                type: 'regulatory_change',
                absolute: 0.18,
                description: 'Rulebooks bloat with machine-generated clauses'
            },
            {
                type: 'tech_progress_event_factor',
                factor: 0.94,
                description: 'Compliance drag and liability chill frontier deployment'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'authoritarian_rise', probability: 0.22, delay: { type: 'months', count: 6 } },
            { targetEvent: 'political_opposition_purge', probability: 0.08, delay: { type: 'months', count: 9 } }
        ]
    },
    {
        id: 'political_opposition_purge',
        name: 'Purge of the Opposition',
        description:
            'Opposition parties, journalists, judges, and organizers are rounded up in waves: charges are theatrical, evidence optional. Parliaments rubber-stamp emergency powers; courts clear dockets with guilty defaults. Blood and prison ships are the face of “stability.” The lesson is carved into cities: govern, obey, or disappear.',
        baseProbability: 0,
        severity: 5,
        duration: { type: 'months', count: 18 },
        assetsAffected: ['stock_index', 'bond_index'],
        primaryEffects: [
            {
                type: 'political_stability_change',
                absolute: -35,
                description: 'Legitimacy curdles even where fear holds'
            },
            { type: 'market_sentiment_change', absolute: -40, description: 'Capital flees anyone who might be next' },
            { type: 'gdp_change', absolute: -0.03, description: 'Talent flight and frozen investment' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.9,
                description: 'Brain drain and broken institutions stall progress'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'genocide_unwanted_demographics', probability: 0.28, delay: { type: 'months', count: 12 } }
        ]
    },
    {
        id: 'genocide_unwanted_demographics',
        name: 'Genocide of Unwanted Groups',
        description:
            'The regime names enemies by ethnicity, creed, caste, or politics—then industrializes their removal: mass detention, organized slaughter, and denial written into law. Neighbors are rewarded for denunciation; borders close to witnesses. The world watches livestreams and files reports nobody enforces. This is not metaphorical “cleansing”; it is piles, pits, and ledgers that do not lie.',
        baseProbability: 0,
        requiredOccurredEvents: ['political_opposition_purge'],
        severity: 5,
        duration: { type: 'years_random', min: 2, max: 6 },
        assetsAffected: ['stock_index', 'bond_index', 'real_estate'],
        primaryEffects: [
            {
                type: 'population_change',
                absolute: -0.025,
                description:
                    'Mass killing campaigns erase targeted populations; global headcount shock is modeled as severe but not extinction-tier'
            },
            { type: 'political_stability_change', absolute: -50, description: 'Moral and logistical shockwaves' },
            { type: 'market_sentiment_change', absolute: -55, description: 'Global revulsion and sanctions whiplash' },
            { type: 'fear_index_change', absolute: 70, description: 'Survivors everywhere recalculate worst cases' },
            {
                type: 'tech_progress_event_factor',
                factor: 0.85,
                description: 'Science and supply chains fracture under atrocity and embargo'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'refugee_crisis', probability: 0.55, delay: { type: 'months', count: 3 } }]
    },
    {
        id: 'lost_generation_dark_age',
        name: 'Lost Generation — Dark Age',
        description:
            'After the collapse, literacy and fabs are luxuries. Libraries burn for warmth; IP is oral rumor. Children grow up without the machines that made the machines—humanity sits in the rubble long enough that progress must be rediscovered, not resumed. It is Mad Max with slower motorcycles: scarcity, warlords, and a horizon where “tech tree” sounds like myth.',
        baseProbability: 0,
        severity: 5,
        duration: { type: 'years_random', min: 4, max: 14 },
        assetsAffected: ['stock_index', 'bond_index', 'real_estate'],
        primaryEffects: [
            {
                type: 'tech_progress_event_factor',
                factor: 0.38,
                description: 'Institutions that coordinate R&D are gone; knowledge decays faster than it rebuilds'
            },
            { type: 'gdp_change', absolute: -0.08, description: 'Output craters while scavenger economies dominate' },
            { type: 'political_stability_change', absolute: -45, description: 'Warlords and famine politics' }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    }
];

/** Ids of events in {@link DYSTOPIA_CASCADE_EVENTS}; used for negative-outcome bias scaling. */
export const DYSTOPIA_CASCADE_EVENT_IDS: ReadonlySet<string> = new Set(DYSTOPIA_CASCADE_EVENTS.map(e => e.id));
