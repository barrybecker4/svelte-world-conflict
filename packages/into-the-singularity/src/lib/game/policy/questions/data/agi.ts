import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_AGI: PolicyQuestion[] = [
    // agi
    {
        id: 'ai_political_office',
        milestoneId: 'agi',
        questionText: 'Should AI entities be able to run for political office?',
        baseProbability: 0.35,
        requirements: [{ decisionId: 'ai_legal_personhood', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.05,
                description: 'Risk of AI going rogue'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Perhaps better governance' },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.033,
                description: 'Faster advancement'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'More cautious advancement'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.005,
                description: 'Slower regulation and economy'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.04,
                description: 'Slower advancement'
            }
        ],
        consequenceYes: 'Perhaps better governance, but also risk of AI being controlled or going rogue',
        consequenceNo: 'Slower, but more cautious advancement of regulation and economy',
        industryBenefitYes: ['ai_ml'],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Legal personhood for AI raises political representation: participation in governance could change policy-making; excluding AI may fuel claims of taxation or obligation without representation.\n\nModel: Yes lowers political stability, raises GDP, and speeds the AI tech multiplier; No raises stability, lowers GDP, and slows the AI tech multiplier. Global; AI industry label is flavor.\n\nDownstream: Only appears if AI legal personhood was approved.'
    },

    {
        id: 'kill_sentient_ai',
        milestoneId: 'agi',
        questionText: 'Should humans be allowed to "kill" or permanently delete a sentient AI?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'ai_legal_personhood', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.05,
                description: 'Higher risk of AI turning against humans'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Ability to stop rogue AI'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.03,
                description: 'AIs faster to integrate into society'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster integration' },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.033,
                description: 'Faster robot integration'
            }
        ],
        consequenceYes: 'Higher risk of AI turning against humans, but also more likely we can stop them if they do',
        consequenceNo: 'AIs are faster to integrate into society with other humans',
        industryBenefitNo: ['ai_ml'],
        helpText:
            'Granting personhood to AI raises the stakes for shutting down harmful or rogue systems. The answer affects both our ability to stop them and the moral status we assign to sentient AI.\n\nModel: Yes raises fear index and lowers political stability; No raises stability, GDP, and the AI tech multiplier. Fear deltas are scaled in simulation.\n\nDownstream: Only asked if legal personhood was approved.'
    },

    {
        id: 'ai_ethical_lethal_decisions',
        milestoneId: 'agi',
        questionText:
            'Should AI systems ever be permitted to make ethical and lethal decisions without human approval?',
        baseProbability: 0.4,
        requirements: [{ decisionId: 'ai_legal_personhood', value: 'no' }],
        effectsYes: [
            {
                macroField: 'aiProductivityGain',
                type: 'macro_delta',
                value: 0.06,
                description: 'Healthcare, military, legal more efficient'
            },
            {
                macroField: 'unemploymentRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Less human employment in those fields'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.049,
                description: 'Faster AI deployment'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'Less risk of AI mistakes at scale'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.008,
                description: 'Professions change slower'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.067,
                description: 'Slower AI rollout'
            }
        ],
        consequenceYes:
            'Healthcare, military, and legal professions become more efficient; less human employment there',
        consequenceNo: 'Healthcare, military, and law do not change as fast; less risk of AI mistakes on a large scale',
        industryBenefitYes: ['ai_ml'],
        industryTamEffectsYes: [{ target: 'ai_ml', factor: 1.05 }],
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Where human-in-the-loop is not required, AI can make life-and-death or high-stakes ethical decisions in healthcare, military, and legal systems. The tradeoff is speed and scale versus human oversight and accountability.\n\nModel: Yes raises AI productivity, unemployment, and the AI tech multiplier, with a positive AI/ML TAM factor on Yes; No raises political stability and lowers GDP and AI tech multiplier. Global.\n\nDownstream: Only if legal personhood was rejected. Unlocks police-armed-robots question.'
    },

    {
        id: 'ai_global_limits',
        milestoneId: 'agi',
        questionText: 'Should there be treaties for global limits on AI capabilities that no nation may exceed?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.03,
                description: 'Slower, safer AI development'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.01,
                description: 'Slower technological growth'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.135,
                description: 'Slower AI development'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: -0.054,
                description: 'Treaty compliance slows overall R&D coordination'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.02, description: 'Faster AI development' },
            { macroField: 'fearIndex', type: 'macro_delta', value: 0.03, description: 'Greater risk of rogue AI' },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.083,
                description: 'Faster AI development'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: 0.049,
                description: 'Open national competition lifts broad research effort'
            }
        ],
        consequenceYes: 'Slower, safer AI development, but also slower economic and technological growth',
        consequenceNo: 'Faster AI development and economic growth, but also greater risk of rogue AI causing harm',
        industryBenefitNo: ['ai_ml'],
        industryTamEffectsYes: [{ target: 'ai_ml', factor: 0.95 }],
        scenarioAxes: { techPro: 'no' },
        helpText:
            'Nations can race ahead on AI capability or agree to treaties that cap what any country may build. The choice balances competitiveness and safety and whether alignment with human values is a precondition for development.\n\nModel: Yes raises political stability, lowers GDP and AI tech multiplier, and applies a negative AI/ML TAM factor on Yes; No raises GDP, fear index, and AI tech multiplier. Global.\n\nDownstream: Yes unlocks the alignment-pause question; affects AI/ML industry TAM.'
    },

    {
        id: 'ai_alignment',
        milestoneId: 'agi',
        questionText: 'Should AI development be paused if we cannot guarantee alignment with human values?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'ai_global_limits', value: 'yes' }],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.02, description: 'AI development slows' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'More guardrails in place'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.162,
                description: 'AI development pauses'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: -0.108,
                description: 'Alignment pauses and reviews slow many research fronts'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'AI development faster' },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.05,
                description: 'Greater risks of AI harming humanity'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.066,
                description: 'AI development accelerates'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: 0.066,
                description: 'Without a pause, cross-domain innovation keeps pace'
            }
        ],
        consequenceYes: 'AI development slows, but more guardrails are put in place',
        consequenceNo: 'AI development is faster, but greater risks of AI killing or enslaving humanity',
        industryBenefitNo: ['ai_ml'],
        scenarioAxes: { techPro: 'no' },
        helpText:
            'Under global limits, the next step is precaution: pause development until alignment with human values is guaranteed. This pits safety against the risk of falling behind or leaving alignment unsolved.\n\nModel: Yes lowers GDP and AI tech multiplier but raises political stability; No raises GDP and AI tech multiplier but raises fear index. Global.\n\nDownstream: Only asked if global AI limits were approved. Affects pace toward singularity.'
    }
];
