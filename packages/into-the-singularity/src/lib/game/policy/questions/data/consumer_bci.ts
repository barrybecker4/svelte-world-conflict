import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_CONSUMER_BCI: PolicyQuestion[] = [
    // consumer_bci
    {
        id: 'tech_read_thoughts',
        milestoneId: 'consumer_bci',
        questionText: 'Should there be regulation to prevent thoughts from being read by external technology?',
        baseProbability: 0.4,
        requirements: [],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.01, description: 'Slower GDP growth' },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: -0.034,
                description: 'Slower BCI (Brain Computer Interface) progress',
                antiTechWeight: 0.45
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: 0.041,
                description: 'Privacy rules build public trust, funding safer neurotech at scale'
            }
        ],
        effectsNo: [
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
                value: 0.049,
                description: 'Faster BCI (Brain Computer Interface) progress'
            }
        ],
        consequenceYes:
            'Mental privacy is protected; BCI development and GDP growth slow relative to an unregulated path',
        consequenceNo: 'Faster progress and BCI adoption; major privacy concerns',
        industryBenefitNo: ['consumer_tech'],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Technology that can decode or influence mental states is advancing. Regulation to block reading thoughts trades off privacy and autonomy against communication, medicine, and control use cases.\n\nModel: Yes adds such regulation: lower GDP growth and a slower global neurotech tech-tree multiplier (neurotech here is a research category on the world tech tree, not a player industry). No avoids that regulation: higher GDP growth, lower political stability, faster neurotech multiplier.\n\nDownstream: Affects neurotech milestone pace; relative tailwinds for Consumer Tech if regulation is rejected (No).'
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
                value: 0.066,
                description: 'Faster neurotech progress'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: 0.099,
                description: 'Augmented cognition lifts productivity across research sectors'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower progress' },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: -0.034,
                description: 'Slower neurotech progress'
            }
        ],
        consequenceYes: 'Faster human evolution, faster tech progress, more inequality',
        consequenceNo: 'Slower, more cautious progress',
        industryBenefitYes: ['consumer_tech', 'semiconductors'],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Neural implants could enhance cognition, blurring the line between human and augmented. The decision affects equality, employability, and how we define human capability and rights.\n\nModel: Yes raises AI productivity gain, cuts political stability, and speeds neurotech; No trims GDP and slows neurotech. Industry labels are flavor.\n\nDownstream: Yes unlocks enhanced-individuals responsibilities and mind-upload questions.'
    }
];
