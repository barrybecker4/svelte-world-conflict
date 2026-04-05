import type { TechMilestone } from '../techTreeMilestonesTypes';

export const BIOTECH_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'gene_editing_diseases',
        name: 'Gene Editing Cures',
        category: 'biotech',
        description: 'Gene editing successfully cures some genetic diseases',
        prerequisites: ['advanced_llms'],
        baseUnlockYear: 2027,
        variance: 1,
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
        baseUnlockYear: 2029,
        variance: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'biotech', factor: 1.3 }]
    },
    {
        id: 'cancer_cured',
        name: 'Cancer Cured',
        category: 'biotech',
        description: 'Cancer becomes fully curable',
        prerequisites: ['gene_editing_many_diseases', 'multimodal_agents'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2031,
        variance: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 85 }]
    },
    {
        id: 'all_disease_cured',
        name: 'All Disease Cured',
        category: 'biotech',
        description: 'All disease cured',
        prerequisites: ['cancer_cured'],
        minDaysAfterPrereq: 220,
        baseUnlockYear: 2035,
        variance: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'lifeExpectancy', macroValue: 95 }]
    },
    {
        id: 'longevity_escape_velocity',
        name: 'Longevity Escape Velocity',
        category: 'biotech',
        description: 'Life expectancy is increasing faster than people age',
        prerequisites: ['all_disease_cured'],
        minDaysAfterPrereq: 220,
        baseUnlockYear: 2037,
        variance: 4,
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
        minDaysAfterPrereq: 220,
        baseUnlockYear: 2040,
        variance: 4,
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
        minDaysAfterPrereq: 220,
        baseUnlockYear: 2044,
        variance: 4,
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
        minDaysAfterPrereq: 220,
        baseUnlockYear: 2045,
        variance: 4,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'biotech', factor: 10 }]
    }
];
