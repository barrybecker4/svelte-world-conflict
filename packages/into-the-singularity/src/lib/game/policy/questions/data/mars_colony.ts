import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_MARS_COLONY: PolicyQuestion[] = [
    {
        id: 'planetary_governance',
        milestoneId: 'mars_colony',
        questionText: "If humans settle other worlds, must they remain subject to Earth's legal systems?",
        baseProbability: 0.45,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'High probability of revolution'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Very hard to maintain governance'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.005,
                description: 'Worlds have own governance'
            }
        ],
        consequenceYes: 'May work initially, but high probability of revolution (like American revolution)',
        consequenceNo: 'Worlds so far away that maintaining governance is very hard. They should have their own',
        helpText:
            'Colonies far from Earth will strain any single legal framework. Extending Earth law could preserve order initially but may fuel revolution (as with colonies historically); local governance could be more practical but harder to control.\n\nModel: Yes lowers political stability (revolution risk). No lowers political stability less but adds a small positive GDP growth nudge. No industry TAM changes in this vote.\n\nDownstream: Affects stability and space-colony narrative.'
    }
];
