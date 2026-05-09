import type { TechMilestone } from '../techTreeMilestonesTypes';

export const ROBOTICS_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'autonomous_vehicles_1_percent',
        name: '1% of Vehicles are Autonomous',
        category: 'robotics',
        description:
            '1% of road travel (by distance) uses vehicles that drive themselves without continuous human control',
        prerequisites: ['advanced_llms'],
        minDaysAfterPrereq: 70,
        difficulty: 19,
        displayOrder: 0,
        licenseTier: 1,
        globalProgress: 35,
        effects: []
    },
    {
        id: 'humanoid_prototype',
        name: 'Humanoid Prototypes',
        category: 'robotics',
        description: 'First working humanoid robot prototypes',
        prerequisites: ['ai_workers_viable'],
        minDaysAfterPrereq: 50,
        difficulty: 16,
        displayOrder: 1,
        licenseTier: 1,
        globalProgress: 5,
        effects: []
    },
    {
        id: 'autonomous_vehicles_10_percent',
        name: '10% of Vehicles are Autonomous',
        category: 'robotics',
        description: '10% of road travel (by distance) is autonomous — early majority scale in leading markets',
        prerequisites: ['ai_workers_viable', 'autonomous_vehicles_1_percent'],
        minDaysAfterPrereq: 115,
        difficulty: 28,
        displayOrder: 2,
        licenseTier: 1,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'humanoid_1_per_1000',
        name: 'Robots 1:1000',
        category: 'robotics',
        description: 'One robot per 1000 humans',
        prerequisites: ['humanoid_prototype', 'graphene_industrial'],
        minDaysAfterPrereq: 98,
        difficulty: 26,
        displayOrder: 3,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'robotics', factor: 2.5 }]
    },
    {
        id: 'autonomous_vehicles_90_percent',
        name: '90% of Vehicles are Autonomous',
        category: 'robotics',
        description:
            'About nine in ten road miles in developed regions are autonomous; legacy human driving persists mainly at the margins',
        prerequisites: ['autonomous_vehicles_10_percent'],
        minDaysAfterPrereq: 130,
        difficulty: 38,
        displayOrder: 4,
        licenseTier: 1,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'humanoid_1_per_100',
        name: 'Robots 1:100',
        category: 'robotics',
        description: 'One robot per 100 humans',
        prerequisites: ['humanoid_1_per_1000'],
        minDaysAfterPrereq: 91,
        difficulty: 29,
        displayOrder: 5,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'robotics', factor: 1.5 }]
    },
    {
        id: 'humanoid_1_per_10',
        name: 'Robots 1:10',
        category: 'robotics',
        description: 'One robot per 10 humans',
        prerequisites: ['humanoid_1_per_100', 'multimodal_agents'],
        minDaysAfterPrereq: 97,
        difficulty: 33,
        displayOrder: 6,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'robotics', factor: 1.4 },
            { type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.4 }
        ]
    },
    {
        id: 'humanoid_1_per_1',
        name: 'Robots 1:1',
        category: 'robotics',
        description: 'One robot per human',
        prerequisites: ['humanoid_1_per_10', 'multimodal_agents'],
        minDaysAfterPrereq: 101,
        difficulty: 35,
        displayOrder: 7,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'robotics', factor: 1.5 },
            { type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.7 }
        ]
    },
    {
        id: 'humanoid_10_per_1',
        name: 'Robots 10:1',
        category: 'robotics',
        description: 'Ten robots per human',
        prerequisites: ['humanoid_1_per_1', 'proto_agi'],
        minDaysAfterPrereq: 110,
        difficulty: 35,
        displayOrder: 8,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'robotics', factor: 1.4 },
            { type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.95 }
        ]
    },
    {
        id: 'humanoid_100_per_1',
        name: 'Robots 100:1',
        category: 'robotics',
        description: 'One hundred robots per human',
        prerequisites: ['humanoid_10_per_1', 'agi'],
        minDaysAfterPrereq: 140,
        difficulty: 44,
        displayOrder: 9,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'robotics', factor: 1.3 },
            { type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.95 }
        ]
    },
    {
        id: 'humanoid_1000_per_1',
        name: 'Robots 1000:1',
        category: 'robotics',
        description: 'One thousand robots per human',
        prerequisites: ['humanoid_100_per_1'],
        minDaysAfterPrereq: 120,
        difficulty: 38,
        displayOrder: 10,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'robotics', factor: 1.3 },
            { type: 'macro_change', macroField: 'unemploymentRate', macroValue: 0.95 }
        ]
    },
    {
        id: 'transcontinental_hyperloop',
        name: 'Transcontinental Hyperloop',
        category: 'robotics',
        description: 'Vacuum-tube maglev networks link countries and continents at aircraft speeds with minimal risk',
        prerequisites: ['humanoid_1_per_100', 'fusion_10_percent'],
        minDaysAfterPrereq: 128,
        difficulty: 34,
        displayOrder: 11,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'robotics', factor: 1.12 }]
    }
];
