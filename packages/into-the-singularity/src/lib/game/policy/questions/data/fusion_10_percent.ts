import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_FUSION_10_PERCENT: PolicyQuestion[] = [
    // fusion_10_percent
    {
        id: 'energy_limits',
        milestoneId: 'fusion_10_percent',
        questionText: 'Should there be upper limits on individual or corporate energy consumption?',
        baseProbability: 0.4,
        requirements: [],
        effectsYes: [
            { macroField: 'energyCostMultiplier', type: 'macro_delta', value: -0.03, description: 'More efficient' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.015, description: 'Slower expansion' },
            {
                macroField: 'techProgressMultiplier_energy',
                type: 'macro_delta',
                value: -0.08,
                description: 'Slower tech expansion'
            }
        ],
        effectsNo: [
            {
                macroField: 'energyCostMultiplier',
                type: 'macro_delta',
                value: 0.02,
                description: 'Slightly higher energy costs'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster expansion' },
            {
                macroField: 'techProgressMultiplier_energy',
                type: 'macro_delta',
                value: 0.025,
                description: 'Faster expansion'
            }
        ],
        consequenceYes: 'Slower, more efficient, more cautious economic and technological expansion',
        consequenceNo: 'Slightly higher energy costs',
        industryBenefitNo: ['energy'],
        helpText:
            'Abundant fusion could enable unlimited consumption or be capped to curb waste and environmental impact. Limits would slow expansion but encourage efficiency; no limits would maximize growth at the cost of sustainability.\n\nModel: Yes lowers energy cost multiplier, trims GDP growth, and slows the energy tech multiplier. No raises energy costs and GDP and speeds the energy tech multiplier. Industry labels are flavor; no automatic TAM change in this question.\n\nDownstream: Affects energy industry TAM and tech progress.'
    }
];
