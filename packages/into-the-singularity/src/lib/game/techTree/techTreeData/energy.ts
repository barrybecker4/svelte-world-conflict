import type { TechMilestone } from '../techTreeMilestonesTypes';

export const ENERGY_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'small_nuclear',
        name: 'Small Nuclear Reactors',
        category: 'energy',
        description: 'Small, safe, modular nuclear fission reactors power datacenters and cities',
        prerequisites: ['advanced_llms'],
        globalProgressEarliestSimulationDay: 5,
        minDaysAfterPrereq: 8,
        difficulty: 13,
        displayOrder: 0,
        licenseTier: 1,
        globalProgress: 25,
        effects: [
            { type: 'tam_multiply', target: 'energy', factor: 1.08 },
            { type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.02 }
        ]
    },
    {
        id: 'fusion_net_gain',
        name: 'Fusion Net Gain',
        category: 'energy',
        description: 'Nuclear fusion achieves net energy gain',
        prerequisites: ['ai_workers_viable'],
        minDaysAfterPrereq: 40,
        difficulty: 13,
        displayOrder: 1,
        licenseTier: 1,
        globalProgress: 30,
        effects: [
            { type: 'tam_multiply', target: 'energy', factor: 1.5 },
            { type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.02 }
        ]
    },
    {
        id: 'fusion_1_percent',
        name: 'Fusion 1%',
        category: 'energy',
        description: 'Fusion provides 1% of global energy',
        prerequisites: ['fusion_net_gain', 'fusion_commercial_magnets'],
        minDaysAfterPrereq: 50,
        difficulty: 18,
        displayOrder: 2,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.9 }]
    },
    {
        id: 'fusion_10_percent',
        name: 'Fusion 10%',
        category: 'energy',
        description: 'Fusion provides 10% of global energy',
        prerequisites: ['fusion_1_percent', 'multimodal_agents', 'solid_state_batteries_sustainable'],
        minDaysAfterPrereq: 35,
        difficulty: 11,
        displayOrder: 3,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.9 }]
    },
    {
        id: 'solar_orbital_power',
        name: 'Solar Orbital Power',
        category: 'energy',
        description: 'Solar farms in space beam energy to earth and data centers',
        prerequisites: ['fusion_10_percent'],
        minDaysAfterPrereq: 32,
        difficulty: 10,
        displayOrder: 4,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.7 }]
    },
    {
        id: 'fusion_40_percent',
        name: 'Fusion 40%',
        category: 'energy',
        description: 'Fusion provides 40% of global energy',
        prerequisites: ['fusion_10_percent'],
        minDaysAfterPrereq: 32,
        difficulty: 11,
        displayOrder: 5,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.5 }]
    },
    {
        id: 'energy_free',
        name: 'Free Energy',
        category: 'energy',
        description: 'Energy becomes essentially free',
        prerequisites: ['fusion_40_percent', 'solar_orbital_power'],
        minDaysAfterPrereq: 40,
        difficulty: 12,
        displayOrder: 6,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_collapse', target: 'energy' },
            { type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.01 }
        ]
    }
];
