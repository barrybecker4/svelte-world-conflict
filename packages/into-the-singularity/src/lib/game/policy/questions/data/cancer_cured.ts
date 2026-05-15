import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_CANCER_CURED: PolicyQuestion[] = [
    {
        id: 'chimeras',
        milestoneId: 'cancer_cured',
        questionText: 'Should human-animal chimeras be allowed?',
        baseProbability: 0.35,
        requirements: [{ decisionId: 'genetic_capabilities', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 1,
                description: 'Humans with animal attributes'
            },
            {
                macroField: 'techProgressMultiplier_biotech',
                type: 'macro_delta',
                value: 0.066,
                description: 'Chimera research accelerates biotech'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Mistakes may cause freaks'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Slower evolution' },
            { macroField: 'politicalStability', type: 'macro_delta', value: 0.01, description: 'Safer evolution' }
        ],
        consequenceYes: 'Humans with attributes of animals. Faster evolution. Mistakes may cause freaks',
        consequenceNo: 'Slower, safer human evolution',
        industryBenefitYes: ['biotech'],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Mixing human and animal cells in embryos could advance research and eventually produce novel beings. The line between human and animal becomes blurry; mistakes could cause serious harm.\n\nModel: Yes raises life expectancy and lowers political stability; No raises life expectancy less but raises stability more. Biotech flavor tailwind on Yes is narrative; mechanics are global.\n\nDownstream: Only if genetic capabilities was approved. Benefits biotech.'
    }
];
