import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_QUANTUM_100_QUBITS: PolicyQuestion[] = [
    {
        id: 'quantum_treaties',
        milestoneId: 'quantum_100_qubits',
        questionText: 'Should there be international treaties governing quantum computing development?',
        baseProbability: 0.45,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'Slower, safer development'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.01,
                description: 'More egalitarian development'
            },
            {
                macroField: 'techProgressMultiplier_quantum',
                type: 'macro_delta',
                value: -0.067,
                description: 'Slower quantum development'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.02,
                description: 'First nation gets advantage'
            },
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.01, description: 'Arms race' },
            {
                macroField: 'techProgressMultiplier_quantum',
                type: 'macro_delta',
                value: 0.083,
                description: 'Faster quantum development'
            }
        ],
        consequenceYes: 'Slower, safer, more egalitarian development',
        consequenceNo: 'First nation to break encryption or reach quantum supremacy has distinct advantage',
        scenarioAxes: { cryptoPro: 'no', techPro: 'no' },
        helpText:
            'International treaties could govern who develops quantum computing and how. Coordination could make development slower and more equitable; a go-it-alone approach could create a first-mover advantage and an arms race.\n\nModel: Yes raises political stability, lowers GDP growth slightly, and slows the quantum tech multiplier. No raises GDP growth, lowers political stability slightly, and speeds the quantum tech multiplier. Effects are global, not tied to a single player industry.\n\nDownstream: Affects quantum tech progress and geopolitical balance.'
    }
];
