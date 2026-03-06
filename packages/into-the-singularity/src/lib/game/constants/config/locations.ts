import type { Industry, Location } from '$lib/game/types';

export interface LocationConfig {
    name: string;
    costMultiplier: number;
    talentMultiplier: number;
    revenueMultiplier: number;
    taxRate: number;
    regulatoryFriction: number;
    industryBonuses: Partial<Record<Industry, number>>;
}

export const LOCATIONS: Record<Location, LocationConfig> = {
    san_francisco: {
        name: 'San Francisco',
        costMultiplier: 1.4,
        talentMultiplier: 1.3,
        revenueMultiplier: 1.1,
        taxRate: 0.3,
        regulatoryFriction: 0.6,
        industryBonuses: { ai_ml: 0.2, consumer_tech: 0.15 }
    },
    austin: {
        name: 'Austin',
        costMultiplier: 1.0,
        talentMultiplier: 1.1,
        revenueMultiplier: 1.0,
        taxRate: 0.2,
        regulatoryFriction: 0.3,
        industryBonuses: { semiconductors: 0.1 }
    },
    new_york: {
        name: 'New York',
        costMultiplier: 1.3,
        talentMultiplier: 1.2,
        revenueMultiplier: 1.1,
        taxRate: 0.32,
        regulatoryFriction: 0.5,
        industryBonuses: { finance: 0.25 }
    },
    shenzhen: {
        name: 'Shenzhen',
        costMultiplier: 0.7,
        talentMultiplier: 1.1,
        revenueMultiplier: 0.95,
        taxRate: 0.25,
        regulatoryFriction: 0.7,
        industryBonuses: { semiconductors: 0.2, robotics: 0.15 }
    },
    london: {
        name: 'London',
        costMultiplier: 1.2,
        talentMultiplier: 1.15,
        revenueMultiplier: 1.05,
        taxRate: 0.28,
        regulatoryFriction: 0.5,
        industryBonuses: { finance: 0.15, biotech: 0.1 }
    },
    singapore: {
        name: 'Singapore',
        costMultiplier: 1.1,
        talentMultiplier: 1.0,
        revenueMultiplier: 1.05,
        taxRate: 0.17,
        regulatoryFriction: 0.2,
        industryBonuses: { finance: 0.1 }
    },
    berlin: {
        name: 'Berlin',
        costMultiplier: 0.9,
        talentMultiplier: 1.1,
        revenueMultiplier: 0.95,
        taxRate: 0.3,
        regulatoryFriction: 0.6,
        industryBonuses: { robotics: 0.1 }
    },
    dubai: {
        name: 'Dubai',
        costMultiplier: 1.0,
        talentMultiplier: 0.9,
        revenueMultiplier: 0.9,
        taxRate: 0.0,
        regulatoryFriction: 0.2,
        industryBonuses: { energy: 0.1 }
    }
};

export const LOCATION_IDS = Object.keys(LOCATIONS) as Location[];
