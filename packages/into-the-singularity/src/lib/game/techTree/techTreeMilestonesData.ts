// Tech tree milestone catalog (data only)

import type { TechMilestone } from './techTreeMilestones';

export const TECH_MILESTONES: TechMilestone[] = [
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
            { type: 'macro_change', macroField: 'aiProductivityGain', macroValue: 0.1 },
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
    },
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
    },
    {
        id: 'fusion_net_gain',
        name: 'Fusion Net Gain',
        category: 'energy',
        description: 'Nuclear fusion achieves net energy gain',
        prerequisites: [],
        baseUnlockYear: 2027,
        variance: 1,
        globalProgress: 0,
        effects: [
            { type: 'tam_multiply', target: 'energy', factor: 1.5 },
            { type: 'macro_change', macroField: 'marketSentiment', macroValue: 0.02 }
        ]
    },
    {
        id: 'fusion_5_percent',
        name: 'Fusion 5%',
        category: 'energy',
        description: 'Fusion provides 5% of global energy',
        prerequisites: ['fusion_net_gain', 'advanced_llms'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2032,
        variance: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.9 }]
    },
    {
        id: 'fusion_10_percent',
        name: 'Fusion 10%',
        category: 'energy',
        description: 'Fusion provides 10% of global energy',
        prerequisites: ['fusion_5_percent'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2035,
        variance: 2,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.9 }]
    },
    {
        id: 'fusion_40_percent',
        name: 'Fusion 40%',
        category: 'energy',
        description: 'Fusion provides 40% of global energy',
        prerequisites: ['fusion_10_percent'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2039,
        variance: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.5 }]
    },
    {
        id: 'solar_orbital_power',
        name: 'Solar Orbital Power',
        category: 'energy',
        description: 'Solar farms in space beam energy to earth and data centers',
        prerequisites: ['fusion_10_percent'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2036,
        variance: 4,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.7 }]
    },
    {
        id: 'energy_free',
        name: 'Free Energy',
        category: 'energy',
        description: 'Energy becomes essentially free',
        prerequisites: ['fusion_40_percent'],
        minDaysAfterPrereq: 220,
        baseUnlockYear: 2044,
        variance: 3,
        globalProgress: 0,
        effects: [
            { type: 'tam_collapse', target: 'energy' },
            { type: 'macro_change', macroField: 'energyCostMultiplier', macroValue: 0.01 }
        ]
    },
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
    },
    {
        id: 'consumer_bci',
        name: 'Consumer BCIs',
        category: 'neurotech',
        description: 'Brain-computer interfaces available to consumers',
        prerequisites: ['advanced_llms'],
        baseUnlockYear: 2028,
        variance: 2,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'cognitive_enhancement',
        name: 'Cognitive Enhancement',
        category: 'neurotech',
        description: 'BCIs enable cognitive enhancement',
        prerequisites: ['consumer_bci'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2033,
        variance: 3,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'aiProductivityGain', macroValue: 0.2 }]
    },
    {
        id: 'memory_expansion',
        name: 'Memory Expansion',
        category: 'neurotech',
        description: 'BCIs enable memory expansion and enhancement',
        prerequisites: ['cognitive_enhancement'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2040,
        variance: 4,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'aiProductivityGain', macroValue: 0.5 }]
    },
    {
        id: 'consciousness_upload',
        name: 'Consciousness Upload',
        category: 'neurotech',
        description: 'Human consciousness can be uploaded to digital substrate',
        prerequisites: ['memory_expansion', 'agi'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2045,
        variance: 4,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'quantum_10_qubits',
        name: '10 logical Qubits',
        category: 'quantum',
        description: 'Quantum computers reach 10 logical qubits',
        prerequisites: [],
        baseUnlockYear: 2027,
        variance: 1,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'semiconductors', factor: 1.2 }]
    },
    {
        id: 'quantum_100_qubits',
        name: '100 logical Qubits',
        category: 'quantum',
        description: 'Quantum computers reach 100 logical qubits',
        prerequisites: ['quantum_10_qubits', 'advanced_llms'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2029,
        variance: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'semiconductors', factor: 1.2 }]
    },
    {
        id: 'quantum_1000_qubits',
        name: '1K Qubits',
        category: 'quantum',
        description: 'Quantum computers reach 1000 qubits',
        prerequisites: ['quantum_100_qubits', 'multimodal_agents'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2031,
        variance: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'semiconductors', factor: 1.2 }]
    },
    {
        id: 'quantum_100k_qubits',
        name: '100K logical Qubits',
        category: 'quantum',
        description: 'Quantum computers reach 100,000 logical qubits',
        prerequisites: ['quantum_1000_qubits'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2034,
        variance: 3,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'semiconductors', factor: 1.5 }]
    },
    {
        id: 'quantum_supremacy',
        name: 'Quantum Supremacy',
        category: 'quantum',
        description: 'Quantum computers achieve supremacy over classical computers',
        prerequisites: ['quantum_100k_qubits'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2037,
        variance: 4,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'quantum_billion',
        name: '1B Qubits',
        category: 'quantum',
        description: 'Quantum computers reach 1 billion qubits',
        prerequisites: ['quantum_supremacy'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2042,
        variance: 4,
        globalProgress: 0,
        effects: []
    },
   {
        id: 'orbital_datacenters',
        name: 'Data Centers in Orbit',
        category: 'space',
        description: 'Permanent data centers in orbit powered by solar power',
        prerequisites: ['advanced_llms'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2029,
        variance: 2,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'moon_landing',
        name: 'Human moon landing',
        category: 'space',
        description: 'Man returns to the Moon for the first time since 1969',
        prerequisites: ['advanced_llms'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2031,
        variance: 2,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'moon_base',
        name: 'Moon Base',
        category: 'space',
        description: 'Permanent Base established on the Moon',
        prerequisites: ['moon_landing'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2033,
        variance: 3,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'mars_landing',
        name: 'Mars Landing',
        category: 'space',
        description: 'First successful human landing on Mars',
        prerequisites: ['advanced_llms'],
        minDaysAfterPrereq: 365,
        baseUnlockYear: 2032,
        variance: 3,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'mars_colony',
        name: 'Mars Colony',
        category: 'space',
        description: 'First permanent human colony on Mars',
        prerequisites: ['mars_landing', 'fusion_net_gain', 'humanoid_1_per_1000'],
        minDaysAfterPrereq: 365,
        baseUnlockYear: 2036,
        variance: 4,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'defense', factor: 1.5 }]
    },
    {
        id: 'mars_terraforming',
        name: 'Terraforming',
        category: 'space',
        description: 'Mars terraforming begins',
        prerequisites: ['mars_colony'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2045,
        variance: 5,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'warp_speed',
        name: 'Warp drive',
        category: 'space',
        description: 'Travel near the speed of light possible',
        prerequisites: ['agi'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2044,
        variance: 4,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'interstellar',
        name: 'Interstellar Mission',
        category: 'space',
        description: 'First interstellar mission launched',
        prerequisites: ['mars_terraforming', 'asi'],
        minDaysAfterPrereq: 180,
        baseUnlockYear: 2054,
        variance: 6,
        globalProgress: 0,
        effects: []
    }
];
