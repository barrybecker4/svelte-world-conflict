import type { BlackSwanEvent } from '../../../../types';

export const AUSTERITY_EVENT: BlackSwanEvent = {
    id: 'austerity',
    name: 'Austerity Measures',
    description: 'Governments implement severe spending cuts to rein in inflation and debt.',
    baseProbability: 0.005,
    severity: 3,
    duration: { type: 'years', count: 2 },
    prerequisites: ['inflation_15', 'debt_to_gdp_1'],
    blockedByEvents: ['bitcoin_standard'],
    primaryEffects: [
        { type: 'inflation_change', absolute: -0.04, description: 'Inflation decreases 4%' },
        { type: 'gdp_change', absolute: -0.02, description: 'GDP growth drops 2%' },
        { type: 'unemployment_change', absolute: 0.02, description: 'Unemployment increases 2%' },
        { type: 'debt_to_gdp_change', absolute: -0.05, description: 'Debt-to-GDP decreases 5%' }
    ],
    secondaryEffects: [],
    cascadeTriggers: [{ targetEvent: 'depression', probability: 0.2, delay: { type: 'months', count: 8 } }]
};
