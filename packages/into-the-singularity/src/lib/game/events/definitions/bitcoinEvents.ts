import type { BlackSwanEvent } from '../../types';

export const BITCOIN_EVENTS: BlackSwanEvent[] = [
    {
        id: 'nation_btc_reserve',
        name: 'Nation Adopts Bitcoin Reserve',
        description: 'A major nation adds Bitcoin to its reserves, driving adoption and price.',
        baseProbability: 0.05,
        severity: 2,
        duration: { type: 'instant' },
        primaryEffects: [
            { type: 'bitcoin_price_change', factor: 1.30, description: 'Bitcoin price increases 30%' },
            { type: 'bitcoin_adoption_change', absolute: 0.12, description: 'Bitcoin adoption increases 12%' },
            { type: 'fiat_confidence_change', absolute: -8, description: 'Fiat confidence drops 8 points' },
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
            { type: 'bitcoin_price_change', factor: 1.50, description: 'Bitcoin price increases 50%' },
            { type: 'bitcoin_adoption_change', absolute: 0.18, description: 'Bitcoin adoption increases 18%' },
            { type: 'fiat_confidence_change', absolute: -15, description: 'Fiat confidence drops 15 points' },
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
            { type: 'bitcoin_price_change', factor: 0.80, description: 'Bitcoin price drops 20%' },
            { type: 'bitcoin_adoption_change', absolute: -0.05, description: 'Bitcoin adoption decreases 5%' },
        ],
        secondaryEffects: [],
        cascadeTriggers: [],
    },
];
