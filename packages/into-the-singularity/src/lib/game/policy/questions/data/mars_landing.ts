import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_MARS_LANDING: PolicyQuestion[] = [
    // mars_landing
    {
        id: 'terraforming',
        milestoneId: 'mars_landing',
        questionText: 'Should we terraform Mars (or other bodies) even if doing so destroys potential native life?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'populationGrowthRateMultiplier',
                type: 'macro_delta',
                value: 0.01,
                description: 'Important for human diversification'
            },
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.01, description: 'Ethical concerns' },
            {
                macroField: 'techProgressMultiplier_space',
                type: 'macro_delta',
                value: 0.099,
                description: 'Terraforming programs drive heavy space engineering'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Higher risk of extinction'
            },
            { macroField: 'fearIndex', type: 'macro_delta', value: 0.02, description: 'Human extinction risk' },
            {
                macroField: 'techProgressMultiplier_space',
                type: 'macro_delta',
                value: -0.04,
                description: 'Slower off-world engineering investment without a terraforming mandate',
                antiTechWeight: 0.55
            }
        ],
        consequenceYes: 'Important for humans to diversify away from Earth',
        consequenceNo: 'Higher risk of human extinction in the future',
        scenarioAxes: { techPro: 'no' },
        helpText:
            'Making Mars or other bodies habitable might destroy native life (e.g. microbes). The choice weighs human diversification and survival against the moral status of potential extraterrestrial life.\n\nModel: Yes nudges population growth multiplier up, political stability down, and speeds the space tech multiplier; No raises political stability and fear index (scaled in simulation) and trims the space tech multiplier. Global.\n\nDownstream: Affects population growth and space colonization narrative.'
    },

    {
        id: 'human_sanctity',
        milestoneId: 'mars_landing',
        questionText:
            'Is the extinction of humanity a uniquely bad outcome that justifies extreme measures to prevent?',
        baseProbability: 0.55,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Justify large sacrifices'
            },
            { macroField: 'fearIndex', type: 'macro_delta', value: -0.02, description: 'Species preservation priority' }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Collaborate with other life'
            },
            { macroField: 'fearIndex', type: 'macro_delta', value: 0.02, description: 'Humanity at risk' }
        ],
        consequenceYes: 'If all humanity at risk, make large sacrifices to preserve our species',
        consequenceNo: 'Every effort to collaborate and harmonize with other life, even if it puts humanity at risk',
        helpText:
            'How much weight to give human survival relative to other values? Prioritizing it justifies extreme measures to prevent extinction; deprioritizing it opens the door to sacrificing human interests for other life or principles.\n\nModel: Yes raises political stability and lowers fear index; No lowers stability and raises fear index. Global.\n\nDownstream: Shapes how extinction and alien-contact events are framed.'
    },

    {
        id: 'celestial_ownership',
        milestoneId: 'mars_landing',
        questionText: 'Should celestial bodies be ownable by nations, corporations, or individuals?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.02,
                description: 'Strong ownership incentives'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'May lead to conflict and wars'
            },
            {
                macroField: 'techProgressMultiplier_space',
                type: 'macro_delta',
                value: 0.198,
                description: 'Property rights accelerate launch, mining, and logistics R&D'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.01, description: 'Slows exploration' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Conflict inevitable eventually'
            }
        ],
        consequenceYes: 'Accelerates space exploration. May lead to conflict and wars',
        consequenceNo: 'Slows exploration. Still likely leads to conflict inevitably',
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Mining and settlement create pressure to assign ownership of moons, asteroids, and planets. Allowing it could accelerate exploration and investment but spark conflict; common heritage could slow development but reduce territorial disputes.\n\nModel: Yes raises GDP and lowers political stability; No lowers GDP and political stability. Global.\n\nDownstream: Affects space economy and colonization incentives.'
    },

    {
        id: 'broadcast_presence',
        milestoneId: 'mars_landing',
        questionText: 'Should we actively broadcast our presence to potential extraterrestrial civilizations?',
        baseProbability: 0.35,
        requirements: [],
        effectsYes: [
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.04,
                description: 'Increased likelihood of alien contact'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Good if aliens friendly' }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Reduced likelihood of contact'
            }
        ],
        consequenceYes: 'Increased likelihood of alien contact. Good if friendly, very bad if not',
        consequenceNo: 'Reduced likelihood of alien contact',
        helpText:
            'Deliberately broadcasting our presence could attract friendly civilizations or hostile ones. The "great filter" and Fermi paradox make the outcome uncertain; the decision is whether to take the risk of contact.\n\nModel: Yes raises fear index and GDP slightly; No raises political stability. Fear deltas are scaled in simulation.\n\nDownstream: Can affect event probabilities and fear-driven outcomes.'
    }
];
