import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_FUSION_5_PERCENT: PolicyQuestion[] = [
    // fusion_5_percent
    {
        id: 'energy_developing_transition',
        milestoneId: 'fusion_5_percent',
        questionText: 'Should wealthy nations be required to fund energy transitions in developing nations?',
        baseProbability: 0.45,
        requirements: [],
        effectsYes: [
            {
                macroField: 'energyCostMultiplier',
                type: 'macro_delta',
                value: -0.05,
                description: 'Helps reach climate goals'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Large cost to developed nations'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'More inequality between nations'
            },
            {
                macroField: 'energyCostMultiplier',
                type: 'macro_delta',
                value: 0.02,
                description: 'Slower to solve climate change'
            }
        ],
        consequenceYes: 'Helps reach climate change goals at expense of large cost to developed nations',
        consequenceNo: 'More inequality between nations. Slower to solve climate change',
        industryBenefitYes: ['energy'],
        helpText:
            'Fusion and clean energy are capital-intensive; developing nations may not afford the transition alone. Who pays—and whether funding is mandatory—balances climate goals against cost and sovereignty.\n\nModel: Yes lowers energy costs and trims political stability; No lowers stability more and raises energy costs. Global macro; energy industry label is flavor.\n\nDownstream: Yes unlocks the fusion-commons question; benefits energy industry.'
    },

    {
        id: 'fusion_commons',
        milestoneId: 'fusion_5_percent',
        questionText:
            'If fusion power becomes widespread, should it be treated as a global commons rather than national property?',
        baseProbability: 0.4,
        requirements: [{ decisionId: 'energy_developing_transition', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'energyCostMultiplier',
                type: 'macro_delta',
                value: -0.04,
                description: 'Helps reach climate goals'
            },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.02,
                description: 'Some nations may use for nefarious purposes'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Developing nations catch up'
            },
            {
                macroField: 'energyCostMultiplier',
                type: 'macro_delta',
                value: -0.02,
                description: 'Greater global economic activity'
            }
        ],
        consequenceYes: 'Helps reach climate goals. Some nations may use technology for nefarious purposes',
        consequenceNo: 'Developing nations catch up faster. Greater global economic activity',
        industryBenefitYes: ['energy'],
        helpText:
            'Widespread fusion creates a fork: treat it as a global commons (no nation owns it) or allow national property. Commons could speed climate progress but reduce incentives; ownership could fuel development and inequality.\n\nModel: Yes lowers energy costs and raises fear index (scaled in simulation); No raises GDP and lowers energy costs less. Global effects.\n\nDownstream: Only if energy-developing-transition was approved. Affects energy industry.'
    }
];
