import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_MARS_TERRAFORMING: PolicyQuestion[] = [
    {
        id: 'protect_microbial_life',
        milestoneId: 'mars_terraforming',
        questionText:
            'If we discover microbial life elsewhere, should we be obligated to protect it even at great cost?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.005,
                description: 'If benign, research advances'
            },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.02,
                description: 'If malignant, catastrophic result possible'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.01,
                description: 'Space exploration slower and more cautious'
            }
        ],
        consequenceYes: 'If benign, learn and research advances. If malignant, possible catastrophic result',
        consequenceNo: 'Space exploration slower and more cautious',
        scenarioAxes: { techPro: 'yes' },
        helpText:
            'Discovery of microbial life elsewhere forces a stance on its moral status and our obligations. Benign life could advance research; malignant or invasive life could pose existential risk. The answer shapes how we explore and exploit space.\n\nModel: Yes lowers GDP slightly and raises fear index; No lowers GDP more. Fear deltas are scaled in simulation.\n\nDownstream: Affects space exploration pace and risk events.'
    },

    {
        id: 'alien_unified_response',
        milestoneId: 'mars_terraforming',
        questionText: 'If we encounter intelligent alien life, should humanity present a unified response?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Outcome depends on alien goals'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Aliens may side with one nation'
            }
        ],
        consequenceYes: 'We can try. Outcome depends on goals and ability of the alien',
        consequenceNo: 'Aliens may side with one nation over another based on interaction',
        helpText:
            'First contact would test human coordination. A single voice could reduce the chance of aliens playing nations off each other; multiple voices might allow flexibility and competition for alliance.\n\nModel: Yes raises political stability; No lowers it. Global.\n\nDownstream: Shapes first-contact and geopolitical event outcomes.'
    },

    {
        id: 'genetic_planet_survival',
        milestoneId: 'mars_terraforming',
        questionText: 'Is it ethical to genetically modify humans to survive in space or on other planets?',
        baseProbability: 0.55,
        requirements: [{ decisionId: 'genetic_capabilities', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'populationGrowthRateMultiplier',
                type: 'macro_delta',
                value: 0.005,
                description: 'Faster colonization'
            },
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 1, description: 'Space-adapted humans' },
            {
                macroField: 'techProgressMultiplier_space',
                type: 'macro_delta',
                value: 0.116,
                description: 'Radiation and physiology work feeds off-world programs'
            },
            {
                macroField: 'techProgressMultiplier_biotech',
                type: 'macro_delta',
                value: 0.116,
                description: 'Human redesign for environments advances biotech'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower colonization' }
        ],
        consequenceYes: 'Faster settlement of other worlds',
        consequenceNo: 'Slower colonization',
        helpText:
            'Surviving long-term in space or on other planets may require genetic modification. Modifying humans for off-Earth environments could accelerate colonization but raises ethical questions about altering the human form for a new niche.\n\nModel: Yes raises population growth multiplier and life expectancy; No lowers GDP slightly. Global.\n\nDownstream: Only if genetic capabilities was approved. Affects space settlement pace.'
    },

    {
        id: 'off_earth_humans',
        milestoneId: 'mars_terraforming',
        questionText: 'Should humans born off-Earth be considered a new legal category?',
        baseProbability: 0.4,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Leads to inequality, social unrest'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Primacy of Earth' }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Stronger incentive for colonization'
            }
        ],
        consequenceYes: 'Leads to inequality, social unrest, primacy of Earth',
        consequenceNo: 'Stronger incentive for colonization',
        helpText:
            'Humans born off-Earth may differ in physiology, culture, and interests. Treating them as a distinct legal category could acknowledge that difference but also create inequality and unrest; treating them the same could strengthen colonization incentives.\n\nModel: Yes lowers political stability and GDP slightly; No raises GDP. Global.\n\nDownstream: Affects space colonization incentives and stability.'
    }
];
