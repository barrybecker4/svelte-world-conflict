import type { BlackSwanEvent } from '../../types';

export const BITCOIN_EVENTS: BlackSwanEvent[] = [
    {
        id: 'nation_btc_reserve',
        name: 'Nation Adopts Bitcoin Reserve',
        description: 'A major nation adds Bitcoin to its reserves, driving adoption and price.',
        baseProbability: 0.03,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'bitcoin_price_change', factor: 1.3, description: 'Bitcoin price increases 30%' },
            { type: 'bitcoin_adoption_change', absolute: 12, description: 'Bitcoin adoption increases 12%' },
            { type: 'fiat_confidence_change', absolute: -8, description: 'Fiat confidence drops 8 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
        id: 'nation_btc_legal_tender',
        name: 'Nation Makes Bitcoin Legal Tender',
        description: 'A major nation declares Bitcoin legal tender, accelerating adoption.',
        baseProbability: 0.025,
        severity: 3,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'bitcoin_price_change', factor: 1.5, description: 'Bitcoin price increases 50%' },
            { type: 'bitcoin_adoption_change', absolute: 16, description: 'Bitcoin adoption increases 16%' },
            { type: 'fiat_confidence_change', absolute: -12, description: 'Fiat confidence drops 12 points' }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    },
    {
            id: 'btc_quantum_proof',
            name: 'Quantum Proof Bitcoin',
            description: 'Researchers implement a mechanism to make bitcoin quantum proof, increasing trust and accelerating adoption.',
            baseProbability: 0.02,
            severity: 3,
            duration: { type: 'instant' },
            primaryEffects: [
                { type: 'bitcoin_price_change', factor: 1.4, description: 'Bitcoin price increases 40%' },
                { type: 'bitcoin_adoption_change', absolute: 12, description: 'Bitcoin adoption increases 12%' },
                { type: 'fiat_confidence_change', absolute: -2, description: 'Fiat confidence drops 2 points' }
            ],
            secondaryEffects: [],
            cascadeTriggers: [
                { targetEvent: 'nation_btc_reserve', probability: 0.4, delay: { type: 'months', count: 4 } },
            ]
        },
    {
        id: 'exchange_hack',
        name: 'Major Exchange Hack',
        description: 'A major cryptocurrency exchange is hacked, shaking confidence.',
        baseProbability: 0.03,
        severity: 2,
        duration: { type: 'weeks', count: 2 },
        primaryEffects: [
            { type: 'bitcoin_price_change', factor: 0.8, description: 'Bitcoin price drops 20%' },
            { type: 'bitcoin_adoption_change', absolute: -5, description: 'Bitcoin adoption decreases 5%' }
        ],
        secondaryEffects: [],
        cascadeTriggers: []
    }
];
