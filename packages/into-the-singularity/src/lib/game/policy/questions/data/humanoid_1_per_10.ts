import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_HUMANOID_1_PER_10: PolicyQuestion[] = [
    {
        id: 'robot_police',
        milestoneId: 'humanoid_1_per_10',
        questionText: 'Should police be permitted to deploy armed robots?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'ai_ethical_lethal_decisions', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.03,
                description: 'Crime goes down dramatically'
            },
            { macroField: 'fearIndex', type: 'macro_delta', value: 0.02, description: 'Potential for misuse' },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: 0.066,
                description: 'Large deployments fund robotics advances'
            }
        ],
        effectsNo: [{ macroField: 'politicalStability', type: 'macro_delta', value: 0, description: 'Status quo' }],
        consequenceYes: 'Crime goes down dramatically. Some potential for misuse',
        consequenceNo: 'Status quo',
        industryTamEffectsYes: [
            { target: 'ai_ml', factor: 1.01 },
            { target: 'robotics', factor: 1.03 }
        ],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Armed robots could dramatically cut crime but also enable state or corporate misuse. The decision arises once AI is permitted to make lethal decisions without human approval.\n\nModel: Yes raises political stability and fear index (scaled in simulation); No is status quo on stability. Yes applies a small negative AI/ML TAM factor.\n\nDownstream: Only if AI lethal decisions were approved. Slightly reduces AI/ML TAM.'
    },

    {
        id: 'robot_sex',
        milestoneId: 'humanoid_1_per_10',
        questionText: 'Is it ethical to create humanoid robots for sexual or romantic purposes?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'robot_emotional_bonds', value: 'yes' }],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.005, description: 'More robot adoption' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Moral decay concerns'
            },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: 0.116,
                description: 'Humanoid industry scales hardware and control stacks'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.004, description: 'Slows integration' }
        ],
        consequenceYes: 'More robot adoption. Moral decay. Robots replace many sex workers',
        consequenceNo: 'Slows integration of robots into society',
        industryBenefitYes: ['robotics'],
        industryBenefitNo: ['ai_ml'],
        industryTamEffectsYes: [
            { target: 'robotics', factor: 1.05 },
            { target: 'ai_ml', factor: 0.97 }
        ],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Companion robots can be extended to romantic or sexual purposes. Allowing that market affects human relationships and labor; prohibiting it slows integration in other domains.\n\nModel: Yes nudges GDP up and stability down; No lowers GDP. Yes adjusts robotics and AI/ML TAM factors. Global.\n\nDownstream: Only if emotional-bonds robots were approved. Affects robotics and AI/ML TAM.'
    }
];
