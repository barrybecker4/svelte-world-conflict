import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_HUMANOID_1_PER_1: PolicyQuestion[] = [
    {
        id: 'robot_contracts',
        milestoneId: 'humanoid_1_per_1',
        questionText: 'Should robots be permitted to own property or enter contracts?',
        baseProbability: 0.5,
        requirements: [{ decisionId: 'ai_legal_personhood', value: 'yes' }],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster robot integration' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Human dissatisfaction'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 2,
                description: 'Robot economic integration boosts adoption'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: 0.041,
                description: 'Contract rights unlock automation investment'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Robot dissatisfaction and protest'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.004, description: 'Slower integration' }
        ],
        consequenceYes: 'Faster integration of robots into society. Potential for human dissatisfaction',
        consequenceNo: 'Potential for robot dissatisfaction and protest',
        industryBenefitYes: ['robotics', 'ai_ml'],
        scenarioAxes: { cryptoPro: 'yes', techPro: 'yes' },
        helpText:
            'Legal personhood for AI leads to the economy: participation as independent actors (contracts, property in their own name) or only through human owners. The choice shapes how robotics and AI/ML integrate into markets.\n\nModel: Yes raises GDP and Bitcoin adoption but lowers stability; No lowers stability more and GDP. Global; industry labels are flavor.\n\nDownstream: Only if AI legal personhood was approved. Affects robotics and AI/ML industries.'
    },

    {
        id: 'robot_responsibility',
        milestoneId: 'humanoid_1_per_1',
        questionText:
            'When a robot causes harm, should it ever be the robot (rather than its creators or owners) that is held responsible?',
        baseProbability: 0.4,
        requirements: [{ decisionId: 'ai_legal_personhood', value: 'yes' }],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster robot integration' },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: 0.066,
                description: 'Clear liability speeds robotics adoption and R&D'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'More robot safety guardrails'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower development' }
        ],
        consequenceYes: 'Faster robot integration into society',
        consequenceNo: 'Slower development of robots, more robot safety guardrails',
        industryBenefitYes: ['robotics'],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Assigning liability for harm caused by robots shapes both innovation and accountability. Holding the robot itself liable could accelerate integration; holding creators or owners liable may improve safety and clarity.\n\nModel: Yes raises GDP; No raises political stability but lowers GDP. Global.\n\nDownstream: Only if legal personhood was approved. Affects robotics industry.'
    }
];
