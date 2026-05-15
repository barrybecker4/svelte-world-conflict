import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_COGNITIVE_ENHANCEMENT: PolicyQuestion[] = [
    // cognitive_enhancement (neurotech)
    {
        id: 'cognitive_enhancement_responsibilities',
        milestoneId: 'consumer_bci',
        questionText: 'Should enhanced individuals have additional rights or responsibilities?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'cognitive_enhancement', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'aiProductivityGain',
                type: 'macro_delta',
                value: 0.05,
                description: 'Certain jobs require enhancements'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: 0.066,
                description: 'Clear rules for enhanced talent unlock broader innovation'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Job restrictions by enhancement'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Status quo'
            }
        ],
        consequenceYes: 'Certain jobs may only be open to those with enhancements (astronaut, researcher, soldier)',
        consequenceNo: 'Status quo',
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Cognitively enhanced individuals may outperform others in key roles. Society must decide whether to treat them the same before the law or assign different rights or responsibilities (e.g. job requirements, legal duties).\n\nModel: Yes raises AI productivity gain and lowers political stability; No raises political stability. Global.\n\nDownstream: Only if cognitive enhancement was approved.'
    },

    {
        id: 'mind_upload_continuation',
        milestoneId: 'consumer_bci',
        questionText: 'Should "uploading" a mind to a computer be considered a continuation of the original person?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Faster progress and adoption'
            },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: 0.041,
                description: 'Faster mind-upload progress'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: 0.099,
                description: 'Legal continuity boosts investment in substrate R&D'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Uploaded entity may not have same rights'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower adoption' },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: -0.034,
                description: 'Slower adoption'
            }
        ],
        consequenceYes: 'Faster progress and adoption of such technology',
        consequenceNo: 'The uploaded entity is distinct and may not have the same rights',
        scenarioAxes: { cryptoPro: 'yes', techPro: 'yes' },
        helpText:
            'Mind-upload technology forces a choice about identity: same person or copy? The answer drives law, inheritance, rights, and how we treat digital beings—and how quickly the technology is adopted.\n\nModel: Yes raises GDP and neurotech multiplier; No lowers political stability, GDP, and neurotech multiplier. Global.\n\nDownstream: Affects neurotech progress and future identity law.'
    }
];
