import type { TechMilestone } from '../techTreeMilestonesTypes';

export const SPACE_TECH_MILESTONES: TechMilestone[] = [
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
