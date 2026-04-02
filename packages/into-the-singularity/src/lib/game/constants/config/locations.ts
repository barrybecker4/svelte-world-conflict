import type { Industry, Location } from '$lib/game/types';

export interface LocationConfig {
    name: string;
    /** WGS84, for map display only */
    latitude: number;
    /** WGS84, for map display only */
    longitude: number;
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
        latitude: 37.7749,
        longitude: -122.4194,
        costMultiplier: 1.4,
        talentMultiplier: 1.3,
        revenueMultiplier: 1.1,
        taxRate: 0.3,
        regulatoryFriction: 0.6,
        industryBonuses: { ai_ml: 0.2, consumer_tech: 0.15 }
    },
    austin: {
        name: 'Austin',
        latitude: 30.2672,
        longitude: -97.7431,
        costMultiplier: 1.0,
        talentMultiplier: 1.1,
        revenueMultiplier: 1.0,
        taxRate: 0.2,
        regulatoryFriction: 0.3,
        industryBonuses: { semiconductors: 0.1 }
    },
    new_york: {
        name: 'New York',
        latitude: 40.7128,
        longitude: -74.006,
        costMultiplier: 1.3,
        talentMultiplier: 1.2,
        revenueMultiplier: 1.1,
        taxRate: 0.32,
        regulatoryFriction: 0.5,
        industryBonuses: { finance: 0.25 }
    },
    shenzhen: {
        name: 'Shenzhen',
        latitude: 22.5431,
        longitude: 114.0579,
        costMultiplier: 0.7,
        talentMultiplier: 1.1,
        revenueMultiplier: 0.95,
        taxRate: 0.25,
        regulatoryFriction: 0.7,
        industryBonuses: { semiconductors: 0.2, robotics: 0.15 }
    },
    london: {
        name: 'London',
        latitude: 51.5074,
        longitude: -0.1278,
        costMultiplier: 1.2,
        talentMultiplier: 1.15,
        revenueMultiplier: 1.05,
        taxRate: 0.28,
        regulatoryFriction: 0.5,
        industryBonuses: { finance: 0.15, biotech: 0.1 }
    },
    singapore: {
        name: 'Singapore',
        latitude: 1.3521,
        longitude: 103.8198,
        costMultiplier: 1.1,
        talentMultiplier: 1.0,
        revenueMultiplier: 1.05,
        taxRate: 0.17,
        regulatoryFriction: 0.2,
        industryBonuses: { finance: 0.1 }
    },
    berlin: {
        name: 'Berlin',
        latitude: 52.52,
        longitude: 13.405,
        costMultiplier: 0.9,
        talentMultiplier: 1.1,
        revenueMultiplier: 0.95,
        taxRate: 0.3,
        regulatoryFriction: 0.6,
        industryBonuses: { robotics: 0.1 }
    },
    dubai: {
        name: 'Dubai',
        latitude: 25.2048,
        longitude: 55.2708,
        costMultiplier: 1.0,
        talentMultiplier: 0.9,
        revenueMultiplier: 0.9,
        taxRate: 0.0,
        regulatoryFriction: 0.2,
        industryBonuses: { energy: 0.1 }
    }
};

export const LOCATION_IDS = Object.keys(LOCATIONS) as Location[];
