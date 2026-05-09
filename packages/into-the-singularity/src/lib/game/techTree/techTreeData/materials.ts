import type { TechMilestone } from '../techTreeMilestonesTypes';

export const MATERIALS_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'graphene_industrial',
        name: 'Graphene (Industrial Scale)',
        category: 'materials',
        description: 'Industrial production of high-quality graphene for composites and electronics',
        prerequisites: ['advanced_llms'],
        minDaysAfterPrereq: 60,
        difficulty: 15,
        displayOrder: 0,
        licenseTier: 1,
        globalProgress: 55,
        effects: [{ type: 'tam_multiply', target: 'semiconductors', factor: 1.05 }]
    },
    {
        id: 'perovskite_solar_commercial',
        name: 'Commercial Perovskite Solar Cells',
        category: 'materials',
        description: 'Stable, efficient perovskite photovoltaics manufactured at scale',
        prerequisites: ['graphene_industrial'],
        minDaysAfterPrereq: 95,
        difficulty: 19,
        displayOrder: 1,
        licenseTier: 2,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'energy', factor: 1.07 },
            { type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.97 }
        ]
    },
    {
        id: 'fusion_commercial_magnets',
        name: 'Commercial Fusion Confinement Magnets',
        category: 'materials',
        description: 'High-field superconducting magnets manufactured for commercial fusion reactors',
        prerequisites: ['graphene_industrial'],
        minDaysAfterPrereq: 95,
        difficulty: 25,
        displayOrder: 2,
        licenseTier: 2,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'energy', factor: 1.05 },
            { type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.02 }
        ]
    },
    {
        id: 'solid_state_batteries_sustainable',
        name: 'Low-Cost Sustainable Batteries',
        category: 'materials',
        description: 'Solid-state and sustainable chemistries drive down storage cost',
        prerequisites: ['graphene_industrial'],
        minDaysAfterPrereq: 50,
        difficulty: 20,
        displayOrder: 3,
        licenseTier: 2,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'energy', factor: 1.05 },
            { type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.96 }
        ]
    },
    {
        id: 'advanced_recycling_circularity',
        name: 'Advanced Recycling',
        category: 'materials',
        description: 'Chemical and mechanical recycling recovers critical materials at high purity',
        prerequisites: ['graphene_industrial'],
        minDaysAfterPrereq: 85,
        difficulty: 17,
        displayOrder: 4,
        licenseTier: 1,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.015 }]
    },
    {
        id: 'structural_steel_3d_printed',
        name: '3D-Printed Structural Steels',
        category: 'materials',
        description: 'Certified structural steel printed for buildings and heavy industry',
        prerequisites: ['graphene_industrial', 'humanoid_prototype'],
        minDaysAfterPrereq: 90,
        difficulty: 21,
        displayOrder: 5,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'robotics', factor: 1.06 }]
    },
    {
        id: 'metamaterials_protection',
        name: 'Metamaterials (Protection)',
        category: 'materials',
        description: 'Engineered metamaterials for shielding, stealth, and impact protection',
        prerequisites: ['graphene_industrial', 'quantum_10_qubits'],
        minDaysAfterPrereq: 75,
        difficulty: 22,
        displayOrder: 6,
        licenseTier: 2,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'defense', factor: 1.1 },
            { type: 'tam_multiply', target: 'semiconductors', factor: 1.04 }
        ]
    },
    {
        id: 'self_healing_infrastructure',
        name: 'Self-Healing Infrastructure',
        category: 'materials',
        description: 'Concrete, coatings, and composites that sense damage and repair in place',
        prerequisites: ['advanced_recycling_circularity', 'structural_steel_3d_printed'],
        minDaysAfterPrereq: 88,
        difficulty: 20,
        displayOrder: 7,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.02 }]
    },
    {
        id: 'electronic_skin_tissue',
        name: 'Electronic Skin and Tissue',
        category: 'materials',
        description: 'Soft, stretchable electronics integrated with biological interfaces',
        prerequisites: ['graphene_industrial', 'gene_editing_diseases'],
        minDaysAfterPrereq: 105,
        difficulty: 23,
        displayOrder: 8,
        licenseTier: 2,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'biotech', factor: 1.08 },
            { type: 'tam_multiply', target: 'consumer_tech', factor: 1.06 }
        ]
    },
    {
        id: 'room_temperature_superconductor',
        name: 'Room-Temperature Superconductivity',
        category: 'materials',
        description: 'Superconductors that operate without cryogenic cooling in practical devices',
        prerequisites: ['metamaterials_protection', 'quantum_1000_qubits'],
        minDaysAfterPrereq: 100,
        difficulty: 28,
        displayOrder: 9,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'semiconductors', factor: 1.15 },
            { type: 'tam_multiply', target: 'energy', factor: 1.1 }
        ]
    },
    {
        id: 'molecular_machines',
        name: 'Molecular Machines',
        category: 'materials',
        description: 'Synthetic molecular motors and assemblers with reliable cycles',
        prerequisites: ['proto_agi', 'room_temperature_superconductor'],
        minDaysAfterPrereq: 95,
        difficulty: 26,
        displayOrder: 10,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'biotech', factor: 1.11 }]
    },
    {
        id: 'molecular_manufacturing',
        name: 'Molecular Manufacturing',
        category: 'materials',
        description: 'Programmable assembly of bulk products from the molecular scale',
        prerequisites: ['molecular_machines', 'agi'],
        minDaysAfterPrereq: 90,
        difficulty: 27,
        displayOrder: 11,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'semiconductors', factor: 1.2 },
            { type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.04 }
        ]
    },
    {
        id: 'manufacturing_4d',
        name: '4D Manufacturing',
        category: 'materials',
        description: 'Materials and structures that reconfigure over time in response to stimuli',
        prerequisites: ['molecular_manufacturing'],
        minDaysAfterPrereq: 85,
        difficulty: 26,
        displayOrder: 12,
        licenseTier: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'robotics', factor: 1.15 },
            { type: 'macro_change', macroField: 'aiProductivityGain', macroValue: 0.05 }
        ]
    },
    {
        id: 'atmospheric_cleaners',
        name: 'Atmospheric Cleaners',
        category: 'materials',
        description: 'Planet-scale capture and breakdown of pollutants restores air quality',
        prerequisites: ['fusion_10_percent'],
        minDaysAfterPrereq: 100,
        difficulty: 28,
        displayOrder: 13,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.025 }]
    },
    {
        id: 'biodegradable_polymers',
        name: 'Biodegradable Polymers',
        category: 'materials',
        description: 'High-performance polymers replace conventional plastics with benign end-of-life chemistry',
        prerequisites: ['graphene_industrial'],
        minDaysAfterPrereq: 92,
        difficulty: 22,
        displayOrder: 14,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.02 }]
    }
];
