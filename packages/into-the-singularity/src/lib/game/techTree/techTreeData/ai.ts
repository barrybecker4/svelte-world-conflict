import type { TechMilestone } from '../techTreeMilestonesTypes';

export const AI_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'advanced_llms',
        name: 'Advanced LLMs',
        category: 'ai',
        description: 'Advanced large language models enable AI assistants',
        prerequisites: [],
        difficulty: 11,
        displayOrder: 0,
        licenseTier: 2,
        globalProgress: 100,
        effects: [{ type: 'unlock_capability', capability: 'ai_assistants' }]
    },
    {
        id: 'ai_workers_viable',
        name: 'AI Workers Viable',
        category: 'ai',
        description: 'AI workers become economically viable',
        prerequisites: ['advanced_llms'],
        globalProgressEarliestSimulationDay: 105,
        minDaysAfterPrereq: 90,
        difficulty: 14,
        displayOrder: 1,
        licenseTier: 2,
        globalProgress: 45,
        effects: [
            { type: 'unlock_capability', capability: 'ai_workers' },
            { type: 'tam_multiply', target: 'ai_ml', factor: 2 }
        ]
    },
    {
        id: 'multimodal_agents',
        name: 'Multimodal AI Agents',
        category: 'ai',
        description: 'AI agents that can process multiple types of input (text, images, audio)',
        prerequisites: ['ai_workers_viable'],
        minDaysAfterPrereq: 100,
        difficulty: 19,
        displayOrder: 2,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'robotics', factor: 1.5 }]
    },
    {
        id: 'proto_agi',
        name: 'Proto-AGI',
        category: 'ai',
        description: 'Early forms of artificial general intelligence',
        prerequisites: ['multimodal_agents'],
        minDaysAfterPrereq: 80,
        difficulty: 17,
        displayOrder: 3,
        licenseTier: 2,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'ai_ml', factor: 3 },
            { type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.03 }
        ]
    },
    {
        id: 'agi',
        name: 'AGI',
        category: 'ai',
        description: 'Artificial General Intelligence achieved',
        prerequisites: ['proto_agi'],
        minDaysAfterPrereq: 95,
        difficulty: 21,
        displayOrder: 4,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'unlock_capability', capability: 'ai_managers' },
            { type: 'tam_multiply', target: 'ai_ml', factor: 5 },
            { type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.05 },
            { type: 'macro_change', macroField: 'bitcoinAdoption', macroValue: 5 }
        ]
    },
    {
        id: 'asi',
        name: 'ASI',
        category: 'ai',
        description: 'Artificial Superintelligence achieved',
        prerequisites: ['agi', 'fusion_1_percent'],
        minDaysAfterPrereq: 73,
        difficulty: 24,
        displayOrder: 5,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'unlock_capability', capability: 'ai_executives' },
            { type: 'tam_multiply', target: 'ai_ml', factor: 10 }
        ]
    },
    {
        id: 'singularity',
        name: 'The Singularity',
        category: 'ai',
        description:
            'Global AI capacity crosses the critical threshold; the world is on the verge of the technological singularity.',
        prerequisites: ['asi', 'energy_free', 'quantum_1000_qubits', 'consciousness_upload'],
        minDaysAfterPrereq: 140,
        minEffectiveDaysAfterPrereq: 120,
        difficulty: 44,
        displayOrder: 6,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'singularityReached', macroValue: 1 }]
    }
];
