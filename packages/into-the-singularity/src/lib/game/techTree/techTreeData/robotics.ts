import type { TechMilestone } from '../techTreeMilestonesTypes';

export const ROBOTICS_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'humanoid_prototype',
        name: 'Humanoid Prototypes',
        category: 'robotics',
        description: 'First working humanoid robot prototypes',
        prerequisites: ['ai_workers_viable'],
        globalProgressEarliestSimulationDay: 150,
        minDaysAfterPrereq: 110,
        difficulty: 14,
        displayOrder: 0,
        licenseTier: 1,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'humanoid_1_per_1000',
        name: 'Robots 1:1000',
        category: 'robotics',
        description: 'One robot per 1000 humans',
        prerequisites: ['humanoid_prototype'],
        minDaysAfterPrereq: 125,
        difficulty: 23,
        displayOrder: 1,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'robotics', factor: 3 }]
    },
    {
        id: 'humanoid_1_per_100',
        name: 'Robots 1:100',
        category: 'robotics',
        description: 'One robot per 100 humans',
        prerequisites: ['humanoid_1_per_1000'],
        minDaysAfterPrereq: 110,
        difficulty: 24,
        displayOrder: 2,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'robotics', factor: 2 }]
    },
    {
        id: 'humanoid_1_per_10',
        name: 'Robots 1:10',
        category: 'robotics',
        description: 'One robot per 10 humans',
        prerequisites: ['humanoid_1_per_100', 'multimodal_agents'],
        minDaysAfterPrereq: 90,
        difficulty: 23,
        displayOrder: 3,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.4 }]
    },
    {
        id: 'humanoid_1_per_1',
        name: 'Robots 1:1',
        category: 'robotics',
        description: 'One robot per human',
        prerequisites: ['humanoid_1_per_10', 'multimodal_agents'],
        minDaysAfterPrereq: 80,
        difficulty: 21,
        displayOrder: 4,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.7 }]
    },
    {
        id: 'humanoid_10_per_1',
        name: 'Robots 10:1',
        category: 'robotics',
        description: 'Ten robots per human',
        prerequisites: ['humanoid_1_per_1', 'proto_agi'],
        minDaysAfterPrereq: 70,
        difficulty: 20,
        displayOrder: 5,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.95 }]
    },
    {
        id: 'humanoid_100_per_1',
        name: 'Robots 100:1',
        category: 'robotics',
        description: 'One hundred robots per human',
        prerequisites: ['humanoid_10_per_1', 'agi'],
        minDaysAfterPrereq: 60,
        difficulty: 21,
        displayOrder: 6,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.95 }]
    },
    {
        id: 'humanoid_1000_per_1',
        name: 'Robots 1000:1',
        category: 'robotics',
        description: 'One thousand robots per human',
        prerequisites: ['humanoid_100_per_1'],
        minDaysAfterPrereq: 50,
        difficulty: 21,
        displayOrder: 7,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.95 }]
    }
];
