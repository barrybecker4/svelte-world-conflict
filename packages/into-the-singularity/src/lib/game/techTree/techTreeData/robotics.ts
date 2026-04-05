import type { TechMilestone } from '../techTreeMilestonesTypes';

export const ROBOTICS_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'humanoid_prototype',
        name: 'Humanoid Prototypes',
        category: 'robotics',
        description: 'First working humanoid robot prototypes',
        prerequisites: ['advanced_llms'],
        baseUnlockYear: 2027,
        variance: 1,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'humanoid_1_per_1000',
        name: 'Robots 1:1000',
        category: 'robotics',
        description: 'One robot per 1000 humans',
        prerequisites: ['humanoid_prototype'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2029,
        variance: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'robotics', factor: 3 }]
    },
    {
        id: 'humanoid_1_per_100',
        name: 'Robots 1:100',
        category: 'robotics',
        description: 'One robot per 100 humans',
        prerequisites: ['humanoid_1_per_1000'],
        minDaysAfterPrereq: 365,
        baseUnlockYear: 2033,
        variance: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'robotics', factor: 2 }]
    },
    {
        id: 'humanoid_1_per_10',
        name: 'Robots 1:10',
        category: 'robotics',
        description: 'One robot per 10 humans',
        prerequisites: ['humanoid_1_per_100', 'multimodal_agents'],
        minDaysAfterPrereq: 300,
        baseUnlockYear: 2036,
        variance: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.4 }]
    },
    {
        id: 'humanoid_1_per_1',
        name: 'Robots 1:1',
        category: 'robotics',
        description: 'One robot per human',
        prerequisites: ['humanoid_1_per_10', 'multimodal_agents'],
        minDaysAfterPrereq: 220,
        baseUnlockYear: 2039,
        variance: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.7 }]
    },
    {
        id: 'humanoid_10_per_1',
        name: 'Robots 10:1',
        category: 'robotics',
        description: 'Ten robots per human',
        prerequisites: ['humanoid_1_per_1', 'proto_agi'],
        minDaysAfterPrereq: 200,
        baseUnlockYear: 2042,
        variance: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.95 }]
    },
    {
        id: 'humanoid_100_per_1',
        name: 'Robots 100:1',
        category: 'robotics',
        description: 'One hundred robots per human',
        prerequisites: ['humanoid_10_per_1', 'agi'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2045,
        variance: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.95 }]
    },
    {
        id: 'humanoid_1000_per_1',
        name: 'Robots 1000:1',
        category: 'robotics',
        description: 'One thousand robots per human',
        prerequisites: ['humanoid_100_per_1'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2047,
        variance: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.95 }]
    }
];
