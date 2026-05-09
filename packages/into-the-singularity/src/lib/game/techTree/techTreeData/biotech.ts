import type { TechMilestone } from '../techTreeMilestonesTypes';

export const BIOTECH_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'gene_editing_diseases',
        name: 'Gene Editing Cures',
        category: 'biotech',
        description: 'Gene editing successfully cures some genetic diseases',
        prerequisites: ['advanced_llms'],
        difficulty: 17,
        displayOrder: 0,
        licenseTier: 1,
        globalProgress: 5,
        effects: [{ type: 'tam_multiply', target: 'biotech', factor: 1.1 }]
    },
    {
        id: 'gene_editing_many_diseases',
        name: 'Many Diseases Cured',
        category: 'biotech',
        description: 'Gene editing successfully cures many diseases',
        prerequisites: ['gene_editing_diseases', 'ai_workers_viable'],
        minDaysAfterPrereq: 90,
        difficulty: 21,
        displayOrder: 1,
        licenseTier: 2,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'biotech', factor: 1.11 },
            { type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 45 }
        ]
    },
    {
        id: 'cancer_cured',
        name: 'Cancer Cured',
        category: 'biotech',
        description: 'Cancer becomes fully curable',
        prerequisites: ['gene_editing_many_diseases', 'multimodal_agents'],
        minDaysAfterPrereq: 110,
        difficulty: 23,
        displayOrder: 2,
        licenseTier: 2,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'biotech', factor: 1.12 },
            { type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 65 }
        ]
    },
    {
        id: 'all_disease_cured',
        name: 'All Disease Cured',
        category: 'biotech',
        description: 'All disease cured',
        prerequisites: ['cancer_cured'],
        minDaysAfterPrereq: 110,
        difficulty: 24,
        displayOrder: 3,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 95 }]
    },
    {
        id: 'longevity_escape_velocity',
        name: 'Longevity Escape Velocity',
        category: 'biotech',
        description: 'Life expectancy is increasing faster than people age',
        prerequisites: ['all_disease_cured'],
        minDaysAfterPrereq: 100,
        difficulty: 24,
        displayOrder: 4,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'biotech', factor: 1.3 },
            { type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 150 }
        ]
    },
    {
        id: 'aging_halted',
        name: 'Aging Halted',
        category: 'biotech',
        description: 'Biological aging process is halted',
        prerequisites: ['longevity_escape_velocity'],
        minDaysAfterPrereq: 105,
        difficulty: 25,
        displayOrder: 5,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'biotech', factor: 1.5 },
            { type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 160 }
        ]
    },
    {
        id: 'aging_reversal',
        name: 'Aging Reversible',
        category: 'biotech',
        description: 'Biological aging process can be reversed',
        prerequisites: ['aging_halted'],
        minDaysAfterPrereq: 115,
        difficulty: 28,
        displayOrder: 6,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'biotech', factor: 1.6 },
            { type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 180 }
        ]
    },
    {
        id: 'immortality',
        name: 'Immortality',
        category: 'biotech',
        description: 'Biological immortality achieved',
        prerequisites: ['aging_reversal'],
        minDaysAfterPrereq: 125,
        difficulty: 31,
        displayOrder: 7,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'biotech', factor: 1.7 }]
    },
    {
        id: 'fusion_powered_farm_towers',
        name: 'Fusion-Powered Farm Towers',
        category: 'biotech',
        description: 'Vertical megastructures produce staple calories at continent scale and end chronic hunger',
        prerequisites: ['fusion_10_percent'],
        minDaysAfterPrereq: 118,
        difficulty: 29,
        displayOrder: 8,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.03 }]
    },
    {
        id: 'nanobot_repair',
        name: 'Nanobot Repair',
        category: 'biotech',
        description: 'Programmable nanoscale agents restore arteries, cells, and organs in vivo',
        prerequisites: ['gene_editing_many_diseases', 'humanoid_1_per_1000'],
        minDaysAfterPrereq: 125,
        difficulty: 32,
        displayOrder: 9,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'biotech', factor: 1.18 }]
    },
    {
        id: 'human_engineering_for_colonization',
        name: 'Human Engineering for Colonization',
        category: 'biotech',
        description: 'Germline and somatic engineering adapts humans for radiation, low pressure, and alien ecosystems',
        prerequisites: ['all_disease_cured'],
        minDaysAfterPrereq: 135,
        difficulty: 38,
        displayOrder: 10,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'biotech', factor: 1.2 }]
    }
];
