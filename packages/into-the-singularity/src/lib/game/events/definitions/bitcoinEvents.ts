import type { BlackSwanEvent } from '../../types';

export const BITCOIN_EVENTS: BlackSwanEvent[] = [
    {
        id: 'bitcoin_standard_approaching',
        name: 'Bitcoin Standard Approaching (Emergency Path)',
        description:
            'Sovereign stress, capital controls, and collapsing fiat legitimacy force an accelerated monetary reset. Parliaments ram through a statutory move to a Bitcoin standard with a hard deadline: the transition takes effect on {TRANSITION_DATE} (at least one year from this notice).\n\n' +
            "Any fiat (cash, debt, bonds, etc.) still held at that time will be converted to BTC at a penalty rate: you will receive half the BTC you would get at today's market price. Moving into Bitcoin before the deadline avoids this penalty and locks in the current rate—but queues are long, rails are patchy, and courts are flooded with challenges.",
        baseProbability: 0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            {
                type: 'political_stability_change',
                absolute: -5,
                description: 'Legitimacy shock as savers are dragooned onto a deadline'
            },
            {
                type: 'fear_index_change',
                absolute: 14,
                description: 'Panic over haircuts, bail-ins, and uneven enforcement'
            },
            {
                type: 'fiat_confidence_change',
                absolute: -6,
                description: 'Fiat is openly treated as a failing settlement layer'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'bitcoin_standard', probability: 1, delay: { type: 'months', count: 12 } },
            { targetEvent: 'btc_quantum_proof', probability: 0.9, delay: { type: 'months', count: 2 } }
        ],
        blockedByEvents: ['bitcoin_standard'],
        isGood: true
    },
    {
        id: 'bitcoin_standard',
        name: 'Bitcoin Standard Achieved',
        requiredOccurredEvents: ['btc_quantum_proof'],
        description:
            'The world has transitioned to Bitcoin as the monetary standard after fiat lost credibility. Under the emergency path, the handoff was coercive and uneven; under an orderly glide, legislatures bought time for balance sheets to adjust. The unit of account is now BTC.\n\n' +
            'Governments collectively deploy whatever Bitcoin reserves they still hold to perform a one-time partial paydown of sovereign debt. The extent of the reduction depends on reserves versus debt at transition. Any remaining debt will be phased out over future years via primary surpluses. No new sovereign debt is issued under a hard money standard.\n\n' +
            'Under a hard money system there is no central bank to create new money. Governments cannot roll over debt by monetizing it. Every unit of spending must be raised through taxation or existing reserves. Persistent deficit spending is therefore not sustainable. Debt must be paid down.',
        baseProbability: 0,
        severity: 3,
        duration: { type: 'instant' },
        primaryEffects: [
            {
                type: 'fear_index_change',
                absolute: -18,
                description: 'Hard money reduces inflation fear and bailout anxiety'
            },
            {
                type: 'market_sentiment_change',
                absolute: 22,
                description: 'Market sentiment improves on credible scarcity'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        isGood: true
    },
    {
        id: 'btc_transition_strategic_commitment',
        name: 'Strategic Bitcoin Standard Commitment',
        description:
            'Major economies publish a coordinated, inflation-aware glide path: Bitcoin is welcomed as settlement collateral and parallel legal tender alongside fiat, with transparent audits and stress-tested bank interoperability. A final switch to BTC as sole unit of account remains possible but is treated as contingent on fiscal performance—not a foregone seizure. The earliest statutory end-state date, if any, is {TRANSITION_DATE}.\n\n' +
            'Markets price this as disciplined integration: voluntary migration, ring-fenced prudential rules for BTC-backed credit, and time for wages, pensions, and contracts to adapt without a single overnight repricing.',
        baseProbability: 0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'bitcoin_adoption_change', absolute: 3, description: 'Bitcoin adoption increases 3%' },
            {
                type: 'inflation_change',
                absolute: -0.025,
                description: 'Inflation decreases 2.5% on inflation-aware glide path'
            },
            {
                type: 'fiat_confidence_change',
                absolute: -2,
                description: 'Fiat confidence dips modestly as alternatives deepen'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        blockedByEvents: ['bitcoin_standard'],
        isGood: true
    },
    {
        id: 'btc_transition_hybrid_dual_anchor',
        name: 'Permanent Dual-Tender Fiscal Anchor',
        description:
            'Treaties and domestic statutes lock in a durable dual-tender regime: Bitcoin and major fiat currencies remain co-equal legal tender indefinitely, with no statutory sunset forcing conversion. Fiscal policy commits to low inflation, open capital accounts for voluntary BTC savings, and independent audits so Bitcoin acts as a hard check on debasement rather than a single mandated numeraire.\n\n' +
            'Households and firms may denominate contracts in either unit; governments publish budgets in fiat while accepting BTC for taxes without treating either side as temporary. The global system explicitly rejects a coercive one-way migration window.',
        baseProbability: 0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'bitcoin_adoption_change', absolute: 3, description: 'Adoption rises on credible long-run rails' },
            {
                type: 'inflation_change',
                absolute: -0.035,
                description: 'Inflation decreases 3.5% on low-inflation fiscal anchor'
            },
            {
                type: 'fiat_confidence_change',
                absolute: 1.5,
                description: 'Anchored expectations restore some fiat trust'
            },
            {
                type: 'market_sentiment_change',
                absolute: 4,
                description: 'Investors price a stable coexistence rather than a cliff-edge conversion'
            },
            {
                type: 'political_stability_change',
                absolute: 2,
                description: 'Explicit pluralism in money reduces winner-take-all political risk'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        blockedByEvents: ['bitcoin_standard'],
        isGood: true
    },
    {
        id: 'btc_transition_dual_legal_tender',
        name: 'Dual Legal Tender Regime',
        description:
            'The staged transition reaches its middle phase: Bitcoin and legacy fiat are both legal tender under clear accounting rules. Sovereigns pilot near-zero-yield BTC-denominated savings instruments while keeping core welfare and payroll systems readable in fiat until legislatures vote each next step.',
        baseProbability: 0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'bitcoin_adoption_change', absolute: 4, description: 'Bitcoin adoption increases 4%' },
            { type: 'market_sentiment_change', absolute: 5, description: 'Markets price an orderly handoff' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        blockedByEvents: ['bitcoin_standard'],
        isGood: true
    },
    {
        id: 'btc_transition_dollar_sunset',
        name: 'Dollar Sunset Phase',
        description:
            'Optional dollar-sunset language applies only on the dated full-standard glide path: new commercial contracts are steered toward BTC settlement where parties choose it, while legacy dollar claims remain enforceable under published conversion tables. Retail rails offer voluntary migration into regulated custody without haircuts for households that opt in early.',
        baseProbability: 0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'bitcoin_adoption_change', absolute: 4, description: 'Bitcoin adoption increases 4%' },
            { type: 'fiat_confidence_change', absolute: -5, description: 'Fiat confidence drops 5 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        blockedByEvents: ['bitcoin_standard'],
        isGood: true
    },
    {
        id: 'btc_transition_final_approach',
        name: 'Final Approach to Bitcoin Standard',
        description:
            'The last interval before a scheduled sole-BTC numeraire: remaining dollar cash and claims for participants still on legacy rails convert at published market rates without penalty because the long runway replaced panic with procedure. Clearing defaults to BTC for new wholesale trades; retail fiat windows narrow only for final reconciliation.',
        baseProbability: 0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'bitcoin_adoption_change', absolute: 3, description: 'Bitcoin adoption increases 3%' },
            {
                type: 'fear_index_change',
                absolute: -6,
                description: 'Uncertainty fades as the deadline is credibly near'
            }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        blockedByEvents: ['bitcoin_standard'],
        isGood: true
    },
    {
        id: 'nation_btc_reserve',
        name: 'Nation Adopts Bitcoin Reserve',
        description: 'A major nation adds Bitcoin to its reserves, driving adoption and price.',
        baseProbability: 0.027,
        probabilityModifiersFromPolicy: [
            { decisionId: 'strict_crypto_regulation', outcome: 'yes', multiplier: 0.45 },
            { decisionId: 'debank_crypto', outcome: 'yes', multiplier: 0.52 },
            { decisionId: 'btc_public_sector_holdings', outcome: 'yes', multiplier: 1.15 }
        ],
        severity: 2,
        duration: { type: 'instant' },
        blockedByEvents: ['bitcoin_standard'],
        primaryEffects: [
            { type: 'bitcoin_price_change', factor: 1.2, description: 'Bitcoin price increases 20%' },
            { type: 'bitcoin_adoption_change', absolute: 5, description: 'Bitcoin adoption increases 5%' },
            { type: 'fiat_confidence_change', absolute: -4, description: 'Fiat confidence drops 4 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'btc_quantum_proof', probability: 0.2, delay: { type: 'months', count: 5 } }]
    },
    {
        id: 'nation_btc_legal_tender',
        name: 'Nation Makes Bitcoin Legal Tender',
        description: 'A major nation declares Bitcoin legal tender, accelerating adoption.',
        baseProbability: 0.019,
        probabilityModifiersFromPolicy: [
            { decisionId: 'strict_crypto_regulation', outcome: 'yes', multiplier: 0.8 },
            { decisionId: 'debank_crypto', outcome: 'yes', multiplier: 0.61 }
        ],
        severity: 2,
        duration: { type: 'instant' },
        blockedByEvents: ['bitcoin_standard'],
        primaryEffects: [
            { type: 'bitcoin_price_change', factor: 1.3, description: 'Bitcoin price increases 30%' },
            { type: 'bitcoin_adoption_change', absolute: 9, description: 'Bitcoin adoption increases 9%' },
            { type: 'fiat_confidence_change', absolute: -8, description: 'Fiat confidence drops 8 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'btc_quantum_proof', probability: 0.2, delay: { type: 'months', count: 4 } }]
    },
    {
        id: 'btc_quantum_proof',
        name: 'Quantum Proof Bitcoin',
        description:
            'Researchers implement a mechanism to make bitcoin quantum proof, increasing trust and accelerating adoption.',
        baseProbability: 0.02,
        severity: 3,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'bitcoin_price_change', factor: 1.35, description: 'Bitcoin price increases 35%' },
            { type: 'bitcoin_adoption_change', absolute: 6, description: 'Bitcoin adoption increases 6%' },
            { type: 'fiat_confidence_change', absolute: -2, description: 'Fiat confidence drops 2 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [{ targetEvent: 'nation_btc_reserve', probability: 0.4, delay: { type: 'months', count: 4 } }],
        isGood: true
    },
    {
        id: 'exchange_hack',
        name: 'Major Exchange Hack',
        description: 'A major cryptocurrency exchange is hacked, shaking confidence.',
        baseProbability: 0.027,
        severity: 2,
        duration: { type: 'weeks', count: 2 },
        primaryEffects: [
            { type: 'bitcoin_price_change', factor: 0.8, description: 'Bitcoin price drops 20%' },
            { type: 'bitcoin_adoption_change', absolute: -5, description: 'Bitcoin adoption decreases 5%' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'bitcoin_quantum_crack', probability: 0.1, delay: { type: 'months', count: 1 } },
            { targetEvent: 'btc_quantum_proof', probability: 0.1, delay: { type: 'months', count: 2 } }
        ],
        repeatable: true
    },
    {
        id: 'bitcoin_quantum_crack',
        name: 'Bitcoin Quantum Crack',
        description:
            'An advanced quantum computer derives private keys from exposed public keys, stealing from the ~4 million Bitcoin with known outputs. Trust in Bitcoin security evaporates, triggering a massive sell-off. An emergency hard fork to quantum-resistant cryptography will likely to succeed within months, but price recovery could take many years.',
        baseProbability: 0.015,
        prerequisites: ['quantum_100k_qubits'],
        blockedByEvents: ['btc_quantum_proof'],
        probabilityModifiersFromPolicy: [
            { decisionId: 'quantum_crack_weapons', outcome: 'yes', multiplier: 0.72 },
            { decisionId: 'quantum_crack_weapons', outcome: 'no', multiplier: 1.18 }
        ],
        severity: 4,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'bitcoin_price_change', factor: 0.01, description: 'Bitcoin price collapses 99%' },
            { type: 'bitcoin_adoption_change', absolute: -40, description: 'Bitcoin adoption plummets 40 points' }
        ],
        secondaryEffects: [
            {
                probability: 0.95,
                effect: {
                    type: 'structural_regime_shift',
                    target: 'bitcoin_quantum_crack',
                    structuralRegimeShift: {
                        durationYears: 5,
                        decayRate: 0.2,
                        assetMultipliers: { bitcoin: -0.12 }
                    },
                    description: 'Post-quantum hard fork succeeds; Bitcoin return depressed then recovers over 5 years'
                },
                description: 'Emergency hard fork to quantum-resistant crypto succeeds'
            },
            {
                probability: 0.95,
                effect: {
                    type: 'bitcoin_price_change',
                    factor: 1.1,
                    description: 'Small bounce on hard fork path announcement'
                },
                description: 'Immediate confidence bounce from upgrade path'
            }
        ],
        cascadeTriggers: [{ targetEvent: 'btc_quantum_proof', probability: 0.8, delay: { type: 'years', count: 1 } }]
    }
];
