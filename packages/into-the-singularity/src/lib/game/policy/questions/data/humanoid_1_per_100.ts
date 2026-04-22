import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_HUMANOID_1_PER_100: PolicyQuestion[] = [
    {
        id: 'robot_emotional_bonds',
        milestoneId: 'humanoid_1_per_100',
        questionText: 'Is it acceptable to create robots designed to form emotional bonds with humans?',
        baseProbability: 0.55,
        requirements: [],
        effectsYes: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'More robot adoption in homes'
            },
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 1,
                description: 'Robots replace healthcare workers'
            },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: 0.025,
                description: 'Faster robot adoption'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.008,
                description: 'Slows integration of robots'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.008,
                description: 'More distrust of robots'
            },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: -0.025,
                description: 'Slower robot integration'
            }
        ],
        consequenceYes: 'More robot adoption in homes. More robots replace healthcare',
        consequenceNo: 'Slows integration of robots into society. More distrust of robots',
        industryBenefitYes: ['robotics'],
        industryTamEffectsYes: [{ target: 'robotics', factor: 1.08 }],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Companion and care robots that elicit attachment could improve adoption and wellbeing—but also raise questions about dependency and what we owe to entities that seem to care.\n\nModel: Yes raises GDP, life expectancy, and robotics tech multiplier; No lowers GDP, stability, and robotics multiplier. Yes applies a positive robotics TAM factor. Global.\n\nDownstream: Yes unlocks the robot-sex question; affects robotics TAM.'
    },

    {
        id: 'robot_value_distribution',
        milestoneId: 'humanoid_1_per_100',
        questionText:
            'If robots and AI generate most economic value, should all humans receive a share regardless of contribution?',
        baseProbability: 0.55,
        requirements: [],
        effectsYes: [
            { macroField: 'politicalStability', type: 'macro_delta', value: 0.02, description: 'Less inequality' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'People have money to spend' }
        ],
        effectsNo: [
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.03, description: 'More inequality' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.015, description: 'Wealth increases faster' }
        ],
        consequenceYes: 'Less inequality. People have money to spend on products produced by robots',
        consequenceNo: 'More inequality. Company shareholders get massive wealth. Wealth increases faster',
        helpText:
            'As robots and AI generate most economic value, who should benefit? The question of universal distribution versus ownership by capital and firms will define inequality and demand in the economy.\n\nModel: Yes raises political stability and GDP; No lowers stability but raises GDP. Global.\n\nDownstream: Yes unlocks the socialism-vs-UBI distribution method question.'
    },

    {
        id: 'robot_value_distribution_method',
        milestoneId: 'humanoid_1_per_100',
        questionText:
            'How should economic value from robots be distributed - via socialism (yes) or taxation and UBI (no)?',
        baseProbability: 0.35,
        requirements: [{ decisionId: 'robot_value_distribution', value: 'yes' }],
        effectsYes: [
            { macroField: 'politicalStability', type: 'macro_delta', value: 0.02, description: 'Even distribution' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.015, description: 'Nationalized companies' }
        ],
        effectsNo: [
            { macroField: 'ubiAmount', type: 'macro_delta', value: 2000, description: 'UBI distributed' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.005, description: 'Higher corporate tax' }
        ],
        consequenceYes: 'All companies nationalized and profits evenly distributed to all people',
        consequenceNo: 'Corporate tax rates increased; money distributed via Universal Basic Income',
        helpText:
            'Once the decision is to share value from robots, the mechanism matters: collective ownership and redistribution (socialism) versus taxation and UBI within a market economy. The choice shapes incentives and long-run growth.\n\nModel: Yes raises political stability but lowers GDP; No raises UBI amount and GDP slightly. Global.\n\nDownstream: Only asked if value-distribution was approved. Shapes long-run political economy.'
    }
];
