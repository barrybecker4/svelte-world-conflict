// Game constants: Industries, Locations, Starting Tiers, AI Tiers

import type { Industry, Location, StartingTier } from '$lib/game/types';
import { DEFAULT_BITCOIN_PRICE } from './bitcoinConstants';

export interface IndustryConfig {
    name: string;
    baseTAM: number; // Initial total addressable market
    baseMargin: number; // Typical profit margin (0-1)
    techTreeStart: string[]; // Tech node IDs (simplified for Phase 1)
    volatility: number;
    regulatoryExposure: number;
}

export interface LocationConfig {
    name: string;
    costMultiplier: number; // 0.7 - 1.4
    talentMultiplier: number; // 0.8 - 1.3
    revenueMultiplier: number; // 0.9 - 1.1
    taxRate: number; // 0.0 - 0.4
    regulatoryFriction: number; // 0.0 - 1.0
    industryBonuses: Partial<Record<Industry, number>>;
}

export interface StartingTierConfig {
    capitalRange: [number, number];
    employeeRange: [number, number];
    creditLimit: number;
}

export type AITier = 'assistant' | 'worker' | 'manager' | 'executive';

export interface AITierConfig {
    name: string;
    availableFrom: number; // Game year when available
    matureFrom: number; // Game year when fully reliable
    baseAnnualCost: number; // Cost per year when first available (drops ~15%/year)
    humanEquivalent: number; // How many humans it replaces
    reliability: (year: number) => number; // 0-1
    capabilities: string[];
}

export const INDUSTRIES: Record<Industry, IndustryConfig> = {
    ai_ml: {
        name: 'AI & Machine Learning',
        baseTAM: 500_000_000_000,
        baseMargin: 0.25,
        techTreeStart: ['advanced_llms'],
        volatility: 0.3,
        regulatoryExposure: 0.7
    },
    robotics: {
        name: 'Robotics & Automation',
        baseTAM: 200_000_000_000,
        baseMargin: 0.2,
        techTreeStart: ['industrial_robots'],
        volatility: 0.25,
        regulatoryExposure: 0.4
    },
    biotech: {
        name: 'Biotechnology',
        baseTAM: 800_000_000_000,
        baseMargin: 0.3,
        techTreeStart: ['gene_editing_basics'],
        volatility: 0.35,
        regulatoryExposure: 0.8
    },
    energy: {
        name: 'Energy',
        baseTAM: 3_000_000_000_000,
        baseMargin: 0.15,
        techTreeStart: ['renewables'],
        volatility: 0.2,
        regulatoryExposure: 0.6
    },
    finance: {
        name: 'Financial Services',
        baseTAM: 1_500_000_000_000,
        baseMargin: 0.22,
        techTreeStart: ['digital_payments'],
        volatility: 0.25,
        regulatoryExposure: 0.9
    },
    semiconductors: {
        name: 'Semiconductors',
        baseTAM: 600_000_000_000,
        baseMargin: 0.35,
        techTreeStart: ['advanced_chips'],
        volatility: 0.3,
        regulatoryExposure: 0.5
    },
    consumer_tech: {
        name: 'Consumer Technology',
        baseTAM: 1_000_000_000_000,
        baseMargin: 0.18,
        techTreeStart: ['mobile_apps'],
        volatility: 0.2,
        regulatoryExposure: 0.3
    },
    defense: {
        name: 'Defense & Aerospace',
        baseTAM: 400_000_000_000,
        baseMargin: 0.12,
        techTreeStart: ['defense_contracts'],
        volatility: 0.1,
        regulatoryExposure: 0.95
    }
};

export const INDUSTRY_IDS: readonly Industry[] = Object.keys(INDUSTRIES) as Industry[];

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

export const LOCATION_IDS: readonly Location[] = Object.keys(LOCATIONS) as Location[];

export const STARTING_TIERS: Record<StartingTier, StartingTierConfig> = {
    seed: {
        capitalRange: [1_000_000, 5_000_000],
        employeeRange: [10, 50],
        creditLimit: 500_000
    },
    seriesA: {
        capitalRange: [5_000_000, 20_000_000],
        employeeRange: [50, 200],
        creditLimit: 5_000_000
    },
    established: {
        capitalRange: [20_000_000, 100_000_000],
        employeeRange: [200, 1000],
        creditLimit: 50_000_000
    }
};

export const AI_TIERS: Record<AITier, AITierConfig> = {
    assistant: {
        name: 'AI Assistant',
        availableFrom: 2024,
        matureFrom: 2027,
        baseAnnualCost: 1_000,
        humanEquivalent: 0.5, // Augments, doesn't replace
        reliability: year => Math.min(0.95, 0.8 + (year - 2024) * 0.05),
        capabilities: ['writing', 'research', 'basic_analysis', 'scheduling']
    },
    worker: {
        name: 'AI Worker',
        availableFrom: 2027,
        matureFrom: 2032,
        baseAnnualCost: 4_000,
        humanEquivalent: 1.0,
        reliability: year => Math.min(0.98, 0.85 + (year - 2027) * 0.03),
        capabilities: ['customer_service', 'data_entry', 'coding', 'design', 'accounting']
    },
    manager: {
        name: 'AI Manager',
        availableFrom: 2035,
        matureFrom: 2040,
        baseAnnualCost: 12_000,
        humanEquivalent: 3.0,
        reliability: year => Math.min(0.99, 0.9 + (year - 2035) * 0.02),
        capabilities: ['project_management', 'resource_allocation', 'performance_tracking']
    },
    executive: {
        name: 'AI Executive',
        availableFrom: 2037,
        matureFrom: 2045,
        baseAnnualCost: 40_000,
        humanEquivalent: 10.0,
        reliability: year => Math.min(0.995, 0.85 + (year - 2037) * 0.02),
        capabilities: ['strategy', 'ma_analysis', 'market_positioning', 'crisis_management']
    }
};

export function getAIAnnualCost(tier: AITier, gameYear: number): number {
    const config = AI_TIERS[tier];
    const yearsAvailable = Math.max(0, gameYear - config.availableFrom);
    return config.baseAnnualCost * Math.pow(0.85, yearsAvailable);
}

export function getAIMonthlyCost(tier: AITier, gameYear: number): number {
    return getAIAnnualCost(tier, gameYear) / 12;
}

// ==================== DEFAULT GAME CONFIGURATION ====================

/** Default maximum number of players in a game */
export const DEFAULT_MAX_PLAYERS = 4;

/** Minimum number of players allowed in a game */
export const DEFAULT_MIN_PLAYERS = 2;

/** Maximum number of players allowed in a game */
export const DEFAULT_MAX_PLAYERS_LIMIT = 100;

/** Default AI difficulty level */
export const DEFAULT_AI_DIFFICULTY: 'easy' | 'medium' | 'hard' = 'medium';

/** Default base time rate (game-days per real second) */
export const DEFAULT_BASE_TIME_RATE = 1;

/** Default initial asset prices */
export const DEFAULT_INITIAL_ASSET_PRICES = {
    stockIndex: 5000,
    bondIndex: 100,
    goldPerOz: 2800,
    bitcoinPrice: DEFAULT_BITCOIN_PRICE,
    realEstateIndex: 400
} as const;

/** Default black swan event multiplier (0.0 - 1.0) */
export const DEFAULT_BLACK_SWAN_MULTIPLIER = 1.0;

/** Default wealth weight for victory calculation (0.0 - 1.0) */
export const DEFAULT_WEALTH_WEIGHT = 0.7;

/** Default humanity weight for victory calculation (0.0 - 1.0) */
export const DEFAULT_HUMANITY_WEIGHT = 0.3;

/** Age after which PENDING games are pruned from KV (24h). Reduces local dev accumulation. */
export const STALE_GAME_TIMEOUT_MS = 24 * 60 * 60 * 1000;

/** Allowed end years for game setup (null = unlimited). UI should filter to current year and later.
 *  Semantics: game ends at the start of the chosen year (e.g. 2028 = first day of 2028). */
export const END_YEAR_OPTIONS = [2028, 2030, 2035, 2040, 2045, 2050] as const;

/** Default end year for new games (null = unlimited). Use null so games run until singularity or last standing unless user picks a year. */
export const DEFAULT_END_YEAR: number | null = null;
