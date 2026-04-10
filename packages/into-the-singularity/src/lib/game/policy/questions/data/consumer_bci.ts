import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_CONSUMER_BCI: PolicyQuestion[] = [
    // consumer_bci
    {
        id: 'tech_read_thoughts',
        milestoneId: 'consumer_bci',
        questionText: 'Should thoughts ever be readable by external technology?',
        baseProbability: 0.4,
        requirements: [],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster progress' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Major privacy concerns'
            },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: 0.03,
                description: 'Faster BCI (Brain Computer Interface) progress'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.01, description: 'Slower BCI progress' },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: -0.03,
                description: 'Slower BCI progress'
            }
        ],
        consequenceYes: 'Faster progress. Many interesting applications. Major privacy concerns',
        consequenceNo: 'Status quo, slower BCI progress',
        industryBenefitYes: ['consumer_tech'],
        helpText:
            'Technology that can decode or influence mental states is advancing. The benefits for communication, medicine, and control are large, but so are the risks to privacy and autonomy.\n\nModel: Yes raises GDP, cuts political stability, and speeds the neurotech tech multiplier. No lowers GDP and slows neurotech. Not limited to consumer tech as an industry.\n\nDownstream: Affects neurotech progress and consumer tech industry.'
    },

    {
        id: 'cognitive_enhancement',
        milestoneId: 'consumer_bci',
        questionText: 'Should cognitive enhancement via neural implants be permitted?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'aiProductivityGain',
                type: 'macro_delta',
                value: 0.05,
                description: 'Faster human evolution'
            },
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.02, description: 'More inequality' },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: 0.03,
                description: 'Faster neurotech progress'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower progress' },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: -0.02,
                description: 'Slower neurotech progress'
            }
        ],
        consequenceYes: 'Faster human evolution, faster tech progress, more inequality',
        consequenceNo: 'Slower, more cautious progress',
        industryBenefitYes: ['consumer_tech', 'semiconductors'],
        helpText:
            'Neural implants could enhance cognition, blurring the line between human and augmented. The decision affects equality, employability, and how we define human capability and rights.\n\nModel: Yes raises AI productivity gain, cuts political stability, and speeds neurotech; No trims GDP and slows neurotech. Industry labels are flavor.\n\nDownstream: Yes unlocks enhanced-individuals responsibilities and mind-upload questions.'
    }
];
