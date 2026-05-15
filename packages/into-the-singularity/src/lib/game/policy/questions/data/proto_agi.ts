import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_PROTO_AGI: PolicyQuestion[] = [
    // proto_agi (requires ai_own_property:yes)
    {
        id: 'ai_legal_personhood',
        milestoneId: 'proto_agi',
        questionText: 'Should sufficiently advanced AI systems be granted legal personhood?',
        baseProbability: 0.4,
        requirements: [{ decisionId: 'ai_own_property', value: 'yes' }],
        effectsYes: [
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.05, description: 'More social unrest' },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.02,
                description: 'Higher economic activity and consumption'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.066,
                description: 'Faster AI integration'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: 0.066,
                description: 'Personhood clarifies incentives for broad automation R&D'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 1,
                description: "AI's use bitcoin for transactions"
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.015,
                description: 'Risk of AI discontent'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.015,
                description: 'Slow growth in economy'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.081,
                description: 'Slower AI growth'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: -0.054,
                description: 'Legal limbo slows cross-industry deployment of AI labor'
            }
        ],
        consequenceYes: 'More social unrest, but also higher economic activity and consumption',
        consequenceNo: 'Risk of AI discontent. Slower growth in the economy',
        industryBenefitYes: ['ai_ml'],
        scenarioAxes: { techPro: 'yes', cryptoPro: 'yes' },
        helpText:
            'With AI able to own property, the next step is rights and responsibilities before the law. Granting legal personhood shapes how AI integrates into contracts, liability, and society.\n\nModel: Yes lowers political stability but raises GDP and the AI tech multiplier. No lowers stability less, lowers GDP, and slows the AI tech multiplier. Effects are global.\n\nDownstream: Required "yes" for AI political office and other personhood-dependent questions.'
    }
];
