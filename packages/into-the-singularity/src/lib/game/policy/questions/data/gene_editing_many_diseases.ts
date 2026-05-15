import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_GENE_EDITING_MANY_DISEASES: PolicyQuestion[] = [
    // gene_editing_many_diseases
    {
        id: 'genetic_parent_choice',
        milestoneId: 'gene_editing_many_diseases',
        questionText: "Should parents have the right to select or modify their children's traits?",
        baseProbability: 0.45,
        requirements: [{ decisionId: 'genetic_capabilities', value: 'yes' }],
        effectsYes: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 2, description: 'Humans evolve faster' },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: 0.041,
                description: 'Selecting for capability compounds human capital over generations'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Parents may choose strange things'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Humans evolve slower' }
        ],
        consequenceYes: 'Humans evolve faster. Parents might choose strange things. Child has no say',
        consequenceNo: 'Humans evolve slower',
        industryBenefitYes: ['biotech'],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            "Once enhancement beyond the natural range is possible, parental choice over children's traits pits autonomy and potential benefit against the child's inability to consent and the risk of harmful or frivolous choices.\n\nModel: Yes raises life expectancy and lowers political stability; No raises life expectancy less. Global.\n\nDownstream: Only if genetic capabilities was approved. Unlocks enhancement-for-all question."
    },

    {
        id: 'genetic_enhancement_for_all',
        milestoneId: 'gene_editing_many_diseases',
        questionText: 'Must human genetic enhancement be available to all rather than just those that can afford it?',
        baseProbability: 0.5,
        requirements: [{ decisionId: 'genetic_parent_choice', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Highly diverse outcomes'
            },
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 1.5,
                description: 'Custom tailoring widespread'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Humans evolve slower' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.03,
                description: 'Inequality in enhancement access'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.005, description: 'Less costly to implement' }
        ],
        consequenceYes: 'Highly diverse outcomes. Choices based on fad or fashion possible',
        consequenceNo: 'Humans evolve slower',
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Where parental enhancement is allowed, access becomes the next divide. Universal access could reduce inequality but increase cost; restricted access could create an enhancement elite and fuel unrest.\n\nModel: Yes lowers political stability and raises life expectancy; No lowers life expectancy less but cuts stability more and nudges GDP. Global.\n\nDownstream: Only if parent choice was approved.'
    },

    {
        id: 'pursue_life_extension',
        milestoneId: 'gene_editing_many_diseases',
        questionText: 'Should radical life extension (living 200+ years) be pursued?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 5,
                description: 'Path toward longevity escape velocity'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Social and economic consequences'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 2,
                description: 'Longer-lived people have lower time preference'
            },
            {
                macroField: 'techProgressMultiplier_biotech',
                type: 'macro_delta',
                value: 0.083,
                description: 'Faster biotech and longevity research'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Rate of increase slows' }
        ],
        consequenceYes: 'Path toward longevity escape velocity. Social and economic consequences for more elderly',
        consequenceNo: 'Rate at which life expectancy increases slows',
        industryBenefitYes: ['biotech'],
        industryTamEffectsYes: [{ target: 'biotech', factor: 1.1 }],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Living 200+ years may soon be within reach. Pursuing it could transform society, work, and demographics; forgoing it preserves the status quo but leaves a possible escape from aging on the table.\n\nModel: Yes raises life expectancy, Bitcoin adoption, and biotech multiplier but lowers stability; No raises life expectancy less. Yes also applies a positive biotech TAM factor. Global.\n\nDownstream: Yes unlocks life-extension-for-all; boosts biotech TAM.'
    },

    {
        id: 'life_extension_available_for_all',
        milestoneId: 'gene_editing_many_diseases',
        questionText: 'If life extension becomes possible, must it be available to everyone?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'pursue_life_extension', value: 'yes' }],
        effectsYes: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 5, description: 'More old people' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Overpopulation concerns'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 2,
                description: 'Broader population with longer time horizons'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.03,
                description: 'Inequality as wealthy accumulate'
            },
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 2, description: 'Limited access' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.005, description: 'Less costly to implement' }
        ],
        consequenceYes:
            'More extreme social and economic consequences. Possible overpopulation if birth rates do not drop',
        consequenceNo: 'Inequality as those with access accumulate even more wealth',
        industryBenefitYes: ['biotech'],
        helpText:
            'Once life extension exists, access divides society. Universal access could cause overpopulation and fiscal strain; restricted access could create a long-lived elite and deepen inequality.\n\nModel: Yes raises life expectancy and Bitcoin adoption but lowers stability; No lowers stability more, raises life expectancy less, and nudges GDP. Global.\n\nDownstream: Only if pursue-life-extension was approved. Affects biotech.'
    }
];
