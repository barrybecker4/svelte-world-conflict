import type { BlackSwanEvent } from '../../types';

export const BITCOIN_EVENTS: BlackSwanEvent[] = [
    {
        id: 'bitcoin_standard_approaching',
        name: 'Bitcoin Standard Approaching',
        description:
            'The world is on track to adopt Bitcoin as the monetary standard. In six months, the transition will take effect on {TRANSITION_DATE}.\n\n' +
            "Any fiat (cash, debt, bonds, etc.) still held at that time will be converted to BTC at a penalty rate: you will receive half the BTC you would get at today's market price. Moving into Bitcoin now avoids this penalty and lets you lock in the current rate.",
        baseProbability: 0,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [],
        secondaryEffects: [],
        cascadeTriggers: [
            { targetEvent: 'bitcoin_standard', probability: 1, delay: { type: 'months', count: 6 } },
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
            'The world has transitioned to Bitcoin as the monetary standard. Adoption and loss of fiat confidence crossed the threshold. The unit of account is now BTC.\n\n' +
            'Governments collectively use their Bitcoin reserves to perform a one-time partial paydown of sovereign debt. The extent of the reduction depends on how much BTC was held in reserve versus the size of debt at transition. Any remaining debt will be phased out over future years via primary surpluses (taxation in excess of spending). No new sovereign debt is issued under a hard money standard.\n\n' +
            'Under a hard money system there is no central bank to create new money. Governments cannot roll over debt by monetizing it. Every unit of spending must be raised through taxation or existing reserves. Persistent deficit spending is therefore not sustainable. Debt must be paid down.',
        baseProbability: 0,
        severity: 3,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'fear_index_change', absolute: -18, description: 'Hard money reduces inflation fear and bailout anxiety' },
            { type: 'market_sentiment_change', absolute: 22, description: 'Market sentiment improves on credible scarcity' }
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
        isGood: true
    },
    {
        id: 'nation_btc_reserve',
        name: 'Nation Adopts Bitcoin Reserve',
        description: 'A major nation adds Bitcoin to its reserves, driving adoption and price.',
        baseProbability: 0.027,
        probabilityModifiersFromPolicy: [
            { decisionId: 'strict_crypto_regulation', outcome: 'yes', multiplier: 0.45 },
            { decisionId: 'debank_crypto', outcome: 'yes', multiplier: 0.52 }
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
        cascadeTriggers: [
            { targetEvent: 'btc_quantum_proof', probability: 0.2, delay: { type: 'months', count: 5 } }
        ]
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
        cascadeTriggers: [
            { targetEvent: 'btc_quantum_proof', probability: 0.2, delay: { type: 'months', count: 4 } }
        ]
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
        cascadeTriggers: [
            { targetEvent: 'btc_quantum_proof', probability: 0.8, delay: { type: 'years', count: 1 } }
        ]
    }
];
