import type { TechMilestone } from '../techTreeMilestonesTypes';

export const BIOTECH_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'gene_editing_diseases',
        name: 'Gene Editing Cures',
        category: 'biotech',
        description: 'Gene editing successfully cures some genetic diseases',
        prerequisites: ['quantum_10_qubits'],
        globalProgressEarliestSimulationDay: 170,
        difficulty: 14,
        displayOrder: 0,
        licenseTier: 1,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'biotech', factor: 1.3 }]
    },
    {
        id: 'gene_editing_many_diseases',
        name: 'Many Diseases Cured',
        category: 'biotech',
        description: 'Gene editing successfully cures many diseases',
        prerequisites: ['gene_editing_diseases'],
        minDaysAfterPrereq: 90,
        difficulty: 21,
        displayOrder: 1,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'biotech', factor: 1.3 }]
    },
    {
        id: 'cancer_cured',
        name: 'Cancer Cured',
        category: 'biotech',
        description: 'Cancer becomes fully curable',
        prerequisites: ['gene_editing_many_diseases', 'multimodal_agents'],
        minDaysAfterPrereq: 160,
        difficulty: 22,
        displayOrder: 2,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 85 }]
    },
    {
        id: 'all_disease_cured',
        name: 'All Disease Cured',
        category: 'biotech',
        description: 'All disease cured',
        prerequisites: ['cancer_cured'],
        minDaysAfterPrereq: 150,
        difficulty: 23,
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
        minDaysAfterPrereq: 140,
        difficulty: 24,
        displayOrder: 4,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'biotech', factor: 5 },
            { type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 150 }
        ]
    },
    {
        id: 'aging_halted',
        name: 'Aging Halted',
        category: 'biotech',
        description: 'Biological aging process is halted',
        prerequisites: ['longevity_escape_velocity'],
        minDaysAfterPrereq: 130,
        difficulty: 23,
        displayOrder: 5,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'biotech', factor: 5 },
            { type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 160 }
        ]
    },
    {
        id: 'aging_reversal',
        name: 'Aging Reversible',
        category: 'biotech',
        description: 'Biological aging process can be reversed',
        prerequisites: ['aging_halted'],
        minDaysAfterPrereq: 80,
        difficulty: 22,
        displayOrder: 6,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'biotech', factor: 5 },
            { type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 180 }
        ]
    },
    {
        id: 'immortality',
        name: 'Immortality',
        category: 'biotech',
        description: 'Biological immortality achieved',
        prerequisites: ['aging_reversal'],
        minDaysAfterPrereq: 90,
        difficulty: 15,
        displayOrder: 7,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'biotech', factor: 10 }]
    }
];
