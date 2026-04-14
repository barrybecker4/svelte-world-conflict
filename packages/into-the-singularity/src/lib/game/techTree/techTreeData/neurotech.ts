import type { TechMilestone } from '../techTreeMilestonesTypes';

export const NEUROTECH_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'consumer_bci',
        name: 'Consumer BCIs',
        category: 'neurotech',
        description: 'Brain-computer interfaces available to consumers',
        prerequisites: ['multimodal_agents'],
        minDaysAfterPrereq: 90,
        globalProgressEarliestSimulationDay: 240,
        difficulty: 16,
        displayOrder: 0,
        licenseTier: 2,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'cognitive_enhancement',
        name: 'Cognitive Enhancement',
        category: 'neurotech',
        description: 'BCIs enable cognitive enhancement',
        prerequisites: ['consumer_bci'],
        minDaysAfterPrereq: 170,
        difficulty: 17,
        displayOrder: 1,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'aiProductivityGain', macroValue: 0.2 }]
    },
    {
        id: 'memory_expansion',
        name: 'Memory Expansion',
        category: 'neurotech',
        description: 'BCIs enable memory expansion and enhancement',
        prerequisites: ['cognitive_enhancement'],
        minDaysAfterPrereq: 140,
        difficulty: 18,
        displayOrder: 2,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'aiProductivityGain', macroValue: 0.5 }]
    },
    {
        id: 'consciousness_upload',
        name: 'Consciousness Upload',
        category: 'neurotech',
        description: 'Human consciousness can be uploaded to digital substrate',
        prerequisites: ['memory_expansion', 'agi'],
        minDaysAfterPrereq: 120,
        difficulty: 29,
        displayOrder: 3,
        licenseTier: 3,
        globalProgress: 0,
        effects: []
    }
];
