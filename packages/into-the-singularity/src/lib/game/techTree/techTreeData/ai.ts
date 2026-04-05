import type { TechMilestone } from '../techTreeMilestonesTypes';

export const AI_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'advanced_llms',
        name: 'Advanced LLMs',
        category: 'ai',
        description: 'Advanced large language models enable AI assistants',
        prerequisites: [],
        baseUnlockYear: 2026,
        variance: 0,
        globalProgress: 100,
        effects: [{ type: 'unlock_capability', capability: 'ai_assistants' }]
    },
    {
        id: 'ai_workers_viable',
        name: 'AI Workers Viable',
        category: 'ai',
        description: 'AI workers become economically viable',
        prerequisites: ['advanced_llms'],
        minDaysAfterPrereq: 60,
        baseUnlockYear: 2028,
        variance: 1,
        globalProgress: 0,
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
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2030,
        variance: 1,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'robotics', factor: 1.5 }]
    },
    {
        id: 'proto_agi',
        name: 'Proto-AGI',
        category: 'ai',
        description: 'Early forms of artificial general intelligence',
        prerequisites: ['multimodal_agents'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2032,
        variance: 2,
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
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2036,
        variance: 4,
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
        prerequisites: ['agi'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2041,
        variance: 5,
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
        prerequisites: ['asi'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2050,
        variance: 5,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'singularityReached', macroValue: 1 }]
    }
];
