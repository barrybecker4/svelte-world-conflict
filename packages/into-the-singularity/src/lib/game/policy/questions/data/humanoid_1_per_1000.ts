import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_HUMANOID_1_PER_1000: PolicyQuestion[] = [
    // humanoid_1_per_1000
    {
        id: 'robot_weapons_banned',
        milestoneId: 'humanoid_1_per_1000',
        questionText: 'Should autonomous weapons be banned under international law?',
        baseProbability: 0.45,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'Slower military AI development'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.003,
                description: 'Disadvantage to compliant nations'
            },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: -0.03,
                description: 'Slower military robotics'
            }
        ],
        effectsNo: [
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.03,
                description: 'Higher risk of Skynet situation'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Wars increasingly waged by robots'
            },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: 0.025,
                description: 'Faster military robotics'
            }
        ],
        consequenceYes: 'Disadvantage to countries that follow that law. Slower military development of AI',
        consequenceNo: 'Wars increasingly waged by robots. Slightly higher risk of robots exterminating humans',
        industryBenefitNo: ['robotics', 'defense'],
        industryTamEffectsYes: [
            { target: 'robotics', factor: 0.96 },
            { target: 'defense', factor: 0.95 }
        ],
        scenarioAxes: { techPro: 'no' },
        helpText:
            'Lethal systems that can act without a human in the loop are already feasible. Banning them under international law could slow an arms race but disadvantage compliant nations; allowing them accelerates military robotics and risk.\n\nModel: Yes raises political stability, trims GDP slightly, slows the robotics tech multiplier, and applies a small negative TAM factor to robotics and defense. No raises fear index and GDP, speeds the robotics tech multiplier, with flavor tailwinds for robotics and defense industries.\n\nDownstream: Affects robotics and defense industry TAM and event probabilities.'
    }
];
