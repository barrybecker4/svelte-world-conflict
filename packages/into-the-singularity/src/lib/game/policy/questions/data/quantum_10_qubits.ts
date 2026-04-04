import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_QUANTUM_10_QUBITS: PolicyQuestion[] = [
    // quantum_10_qubits
    {
        id: 'quantum_crack_weapons',
        milestoneId: 'quantum_10_qubits',
        questionText:
            'Should quantum computing capabilities that can break current encryption be classified as weapons?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            { macroField: 'politicalStability', type: 'macro_delta', value: 0.02, description: 'Slows proliferation' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Use may be made illegal' },
            {
                macroField: 'techProgressMultiplier_quantum',
                type: 'macro_delta',
                value: -0.02,
                description: 'Slows quantum development'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Strong incentives for quantum resistance'
            },
            {
                macroField: 'techProgressMultiplier_quantum',
                type: 'macro_delta',
                value: 0.02,
                description: 'Accelerates quantum resistance'
            }
        ],
        consequenceYes: 'Their use may be made illegal. Slows proliferation',
        consequenceNo: 'Strong incentives to accelerate quantum resistance in all systems',
        helpText:
            'Quantum computers may break current encryption. Treating such capability as a weapon would slow proliferation and restrict use but also slow beneficial development; not doing so accelerates both quantum and quantum-resistant security.\n\nDownstream: Affects quantum tech progress and security landscape.'
    }
];
