import type { BlackSwanEvent } from '../../../../types';

export const GLOBAL_CBDC_LAUNCH_EVENT: BlackSwanEvent = {
    id: 'global_cbdc_launch',
    name: 'Global CBDC Launch',
    description:
        'Major central banks launch digital currencies, reshaping the monetary landscape and competing with private alternatives.',
    blockedByEvents: ['bitcoin_standard'],
    baseProbability: 0.019,
    severity: 3,
    probabilityModifiersFromPolicy: [
        { decisionId: 'strict_crypto_regulation', outcome: 'yes', multiplier: 1.85 },
        { decisionId: 'debank_crypto', outcome: 'yes', multiplier: 1.38 }
    ],
    duration: { type: 'months', count: 6 },
    assetsAffected: ['stock_index'],
    primaryEffects: [
        {
            type: 'fiat_confidence_change',
            absolute: 8,
            description: 'Fiat confidence increases 8 points (state money legitimized)'
        },
        { type: 'regulatory_change', absolute: 0.15, description: 'Regulatory environment increases 15%' }
    ],
    secondaryEffects: [
        {
            probability: 0.5,
            effect: {
                type: 'bitcoin_adoption_change',
                absolute: 2,
                description: 'Bitcoin adoption increases 2% (competition narrative)'
            },
            description: 'CBDCs highlight need for neutral alternative'
        },
        {
            probability: 0.5,
            effect: {
                type: 'bitcoin_adoption_change',
                absolute: -2,
                description: 'Bitcoin adoption decreases 2% (legitimacy of state money)'
            },
            description: 'State digital currencies gain trust'
        }
    ],
    cascadeTriggers: [
        { targetEvent: 'authoritarian_rise', probability: 0.3, delay: { type: 'months', count: 9 } },
        { targetEvent: 'currency_reset_bitcoin', probability: 0.1, delay: { type: 'months', count: 12 } },
        { targetEvent: 'sovereign_debt_crisis', probability: 0.1, delay: { type: 'months', count: 12 } },
        { targetEvent: 'cbdc_social_credit_mesh', probability: 0.28, delay: { type: 'months', count: 8 } },
        { targetEvent: 'cbdc_expiring_wallets', probability: 0.24, delay: { type: 'months', count: 10 } },
        { targetEvent: 'cbdc_merchant_category_locks', probability: 0.22, delay: { type: 'months', count: 7 } },
        { targetEvent: 'bank_run_cascade', probability: 0.14, delay: { type: 'months', count: 5 } }
    ]
};
