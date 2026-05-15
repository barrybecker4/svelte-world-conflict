import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_GENE_EDITING_DISEASES: PolicyQuestion[] = [
    // gene_editing_diseases
    {
        id: 'genetic_enhancement',
        milestoneId: 'gene_editing_diseases',
        questionText: 'Should genetic enhancement of human embryos be permitted?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 2,
                description: 'Faster progress to disease eradication'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Mistakes cause deformities'
            },
            {
                macroField: 'techProgressMultiplier_biotech',
                type: 'macro_delta',
                value: 0.066,
                description: 'Faster biotech progress'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.005,
                description: 'Slower technological advancement'
            },
            {
                macroField: 'techProgressMultiplier_biotech',
                type: 'macro_delta',
                value: -0.034,
                description: 'Slower biotech progress'
            }
        ],
        consequenceYes: 'Faster progress toward disease eradication. Mistakes result in babies with deformities',
        consequenceNo: 'Humans stay as they are. Somewhat slower technological advancement',
        industryBenefitYes: ['biotech'],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Gene editing can eliminate disease or enhance embryos. Allowing enhancement at all balances medical benefit against the risk of mistakes and a shift in what it means to be human.\n\nModel: Yes raises life expectancy and biotech tech multiplier but lowers political stability; No lowers GDP and biotech multiplier. Global.\n\nDownstream: Yes unlocks genetic-capabilities and related questions; benefits biotech.'
    },
    {
        id: 'genetic_capabilities',
        milestoneId: 'gene_editing_diseases',
        questionText: 'Is it acceptable to create humans with capabilities beyond the current natural range?',
        baseProbability: 0.4,
        requirements: [{ decisionId: 'genetic_enhancement', value: 'yes' }],
        effectsYes: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 2, description: 'Humans evolve faster' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Evolution now controlled by AI and humans'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Humans evolve slower' }
        ],
        consequenceYes: 'Humans start to evolve faster. Direction controlled by AI and humans rather than nature',
        consequenceNo: 'Humans evolve slower',
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Once enhancement for disease is allowed, the frontier shifts to pushing past the current human range. The stakes rise: are we only healing, or deliberately redesigning the species?\n\nModel: Yes raises life expectancy and lowers political stability; No raises life expectancy less. Global.\n\nDownstream: Only if genetic enhancement was approved. Unlocks parent choice and chimeras questions.'
    },
    {
        id: 'should_eliminate_all_disease',
        milestoneId: 'gene_editing_diseases',
        questionText: 'Should we eliminate genetic diseases from the human gene pool if we can?',
        baseProbability: 0.6,
        requirements: [],
        effectsYes: [
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 3,
                description: 'Faster progress toward curing all disease'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Unintended consequences possible'
            },
            {
                macroField: 'techProgressMultiplier_biotech',
                type: 'macro_delta',
                value: 0.049,
                description: 'Faster biotech progress'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Slower progress' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'More cautious progress' }
        ],
        consequenceYes:
            'Faster progress toward curing all disease. Possible unintended consequences. More elderly people',
        consequenceNo: 'Slower, more cautious progress',
        industryBenefitYes: ['biotech'],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Heritable genetic diseases may soon be editable out of the gene pool. The stakes include eradication of suffering, unintended consequences, equity of access, and lasting demographic change.\n\nModel: Yes raises life expectancy and biotech multiplier but lowers stability; No raises life expectancy less and lowers GDP. Global.\n\nDownstream: Affects biotech industry and demographic trends.'
    }
];
