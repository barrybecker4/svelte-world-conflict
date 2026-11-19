import type { Industry, Location } from '#lib/game/types.js';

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
    },
    tel_aviv: {
        name: 'Tel Aviv',
        latitude: 32.0853,
        longitude: 34.7818,
        costMultiplier: 1.1,
        talentMultiplier: 1.2,
        revenueMultiplier: 1.0,
        taxRate: 0.24,
        regulatoryFriction: 0.45,
        industryBonuses: { defense: 0.15, ai_ml: 0.1 }
    },
    bengaluru: {
        name: 'Bengaluru',
        latitude: 12.9716,
        longitude: 77.5946,
        costMultiplier: 0.8,
        talentMultiplier: 1.25,
        revenueMultiplier: 0.95,
        taxRate: 0.22,
        regulatoryFriction: 0.4,
        industryBonuses: { ai_ml: 0.15, consumer_tech: 0.1 }
    },
    stockholm: {
        name: 'Stockholm',
        latitude: 59.3293,
        longitude: 18.0686,
        costMultiplier: 1.0,
        talentMultiplier: 1.15,
        revenueMultiplier: 1.0,
        taxRate: 0.3,
        regulatoryFriction: 0.45,
        industryBonuses: { consumer_tech: 0.1, biotech: 0.1 }
    },
    tokyo: {
        name: 'Tokyo',
        latitude: 35.6762,
        longitude: 139.6503,
        costMultiplier: 1.2,
        talentMultiplier: 1.2,
        revenueMultiplier: 1.1,
        taxRate: 0.3,
        regulatoryFriction: 0.5,
        industryBonuses: { robotics: 0.2, semiconductors: 0.1 }
    },
    beijing: {
        name: 'Beijing',
        latitude: 39.9042,
        longitude: 116.4074,
        costMultiplier: 0.9,
        talentMultiplier: 1.15,
        revenueMultiplier: 1.05,
        taxRate: 0.25,
        regulatoryFriction: 0.75,
        industryBonuses: { ai_ml: 0.15, semiconductors: 0.1 }
    },
    seoul: {
        name: 'Seoul',
        latitude: 37.5665,
        longitude: 126.978,
        costMultiplier: 1.0,
        talentMultiplier: 1.2,
        revenueMultiplier: 1.05,
        taxRate: 0.24,
        regulatoryFriction: 0.45,
        industryBonuses: { semiconductors: 0.2, robotics: 0.1 }
    },
    toronto: {
        name: 'Toronto',
        latitude: 43.6532,
        longitude: -79.3832,
        costMultiplier: 1.05,
        talentMultiplier: 1.15,
        revenueMultiplier: 1.0,
        taxRate: 0.27,
        regulatoryFriction: 0.4,
        industryBonuses: { ai_ml: 0.1, finance: 0.1 }
    },
    paris: {
        name: 'Paris',
        latitude: 48.8566,
        longitude: 2.3522,
        costMultiplier: 1.1,
        talentMultiplier: 1.1,
        revenueMultiplier: 1.0,
        taxRate: 0.31,
        regulatoryFriction: 0.6,
        industryBonuses: { biotech: 0.1, finance: 0.1 }
    },
    zurich: {
        name: 'Zurich',
        latitude: 47.3769,
        longitude: 8.5417,
        costMultiplier: 1.2,
        talentMultiplier: 1.1,
        revenueMultiplier: 1.1,
        taxRate: 0.2,
        regulatoryFriction: 0.35,
        industryBonuses: { finance: 0.2, robotics: 0.1 }
    },
    sao_paulo: {
        name: 'Sao Paulo',
        latitude: -23.5505,
        longitude: -46.6333,
        costMultiplier: 0.85,
        talentMultiplier: 1.0,
        revenueMultiplier: 0.95,
        taxRate: 0.27,
        regulatoryFriction: 0.5,
        industryBonuses: { consumer_tech: 0.1, finance: 0.1 }
    }
};

export const LOCATION_IDS = Object.keys(LOCATIONS) as Location[];
