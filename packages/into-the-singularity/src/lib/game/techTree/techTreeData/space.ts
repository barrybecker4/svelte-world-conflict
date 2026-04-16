import type { TechMilestone } from '../techTreeMilestonesTypes';

export const SPACE_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'moon_landing',
        name: 'Human moon landing',
        category: 'space',
        description: 'Man returns to the Moon for the first time since 1969',
        prerequisites: ['fusion_net_gain'],
        minDaysAfterPrereq: 69,
        difficulty: 24,
        displayOrder: 0,
        licenseTier: 2,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'orbital_datacenters',
        name: 'Data Centers in Orbit',
        category: 'space',
        description: 'Permanent data centers in orbit powered by solar power',
        prerequisites: ['humanoid_prototype', 'fusion_net_gain'],
        minDaysAfterPrereq: 115,
        difficulty: 31,
        displayOrder: 1,
        licenseTier: 2,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'moon_base',
        name: 'Moon Base',
        category: 'space',
        description: 'Permanent Base established on the Moon',
        prerequisites: ['moon_landing'],
        minDaysAfterPrereq: 105,
        difficulty: 27,
        displayOrder: 2,
        licenseTier: 2,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'mars_landing',
        name: 'Mars Landing',
        category: 'space',
        description: 'First successful human landing on Mars',
        prerequisites: ['moon_base'],
        minDaysAfterPrereq: 160,
        difficulty: 33,
        displayOrder: 3,
        licenseTier: 2,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'mars_colony',
        name: 'Mars Colony',
        category: 'space',
        description: 'First permanent human colony on Mars',
        prerequisites: ['mars_landing', 'fusion_net_gain', 'humanoid_1_per_1000'],
        minDaysAfterPrereq: 120,
        difficulty: 35,
        displayOrder: 4,
        licenseTier: 3,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'defense', factor: 1.5 }]
    },
    {
        id: 'mars_terraforming',
        name: 'Terraforming',
        category: 'space',
        description: 'Mars terraforming begins',
        prerequisites: ['mars_colony'],
        minDaysAfterPrereq: 95,
        difficulty: 37,
        displayOrder: 5,
        licenseTier: 3,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'warp_speed',
        name: 'Warp drive',
        category: 'space',
        description: 'Travel near the speed of light possible',
        prerequisites: ['asi', 'energy_free'],
        minDaysAfterPrereq: 97,
        difficulty: 34,
        displayOrder: 6,
        licenseTier: 3,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'interstellar',
        name: 'Interstellar Mission',
        category: 'space',
        description: 'First interstellar mission launched',
        prerequisites: ['warp_speed', 'asi'],
        minDaysAfterPrereq: 95,
        difficulty: 31,
        displayOrder: 7,
        licenseTier: 3,
        globalProgress: 0,
        effects: []
    }
];
