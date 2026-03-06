import type { StartingTier } from '$lib/game/types';

export interface StartingTierConfig {
    capitalRange: [number, number];
    employeeRange: [number, number];
    creditLimit: number;
}

export interface StartingTierOption {
    tier: StartingTier;
    label: string;
    optionLabel: string;
    capitalRange: [number, number];
    employeeRange: [number, number];
}

const MILLION = 1_000_000;

function getCapitalRangeLabel(capitalRange: [number, number]): string {
    const [minimumCapital, maximumCapital] = capitalRange;
    return `$${minimumCapital / MILLION}M-$${maximumCapital / MILLION}M`;
}

function getEmployeeRangeLabel(employeeRange: [number, number]): string {
    const [minimumEmployees, maximumEmployees] = employeeRange;
    return `${minimumEmployees}-${maximumEmployees} employees`;
}

function createStartingTierOption(tier: StartingTier): StartingTierOption {
    const config = STARTING_TIERS[tier];
    const label = STARTING_TIER_LABELS[tier];
    const capitalLabel = getCapitalRangeLabel(config.capitalRange);
    const employeeLabel = getEmployeeRangeLabel(config.employeeRange);
    return {
        tier,
        label,
        optionLabel: `${label} (${capitalLabel}, ${employeeLabel})`,
        capitalRange: config.capitalRange,
        employeeRange: config.employeeRange
    };
}

export const STARTING_TIERS: Record<StartingTier, StartingTierConfig> = {
    small: {
        capitalRange: [1_000_000, 5_000_000],
        employeeRange: [10, 50],
        creditLimit: 500_000
    },
    medium: {
        capitalRange: [5_000_000, 20_000_000],
        employeeRange: [50, 200],
        creditLimit: 5_000_000
    },
    large: {
        capitalRange: [20_000_000, 100_000_000],
        employeeRange: [200, 1000],
        creditLimit: 50_000_000
    }
};

export const STARTING_TIER_IDS = Object.keys(STARTING_TIERS) as StartingTier[];

export const STARTING_TIER_LABELS: Record<StartingTier, string> = {
    small: 'Startup',
    medium: 'Medium',
    large: 'Large'
};

export const STARTING_TIER_OPTIONS = STARTING_TIER_IDS.map(createStartingTierOption);

export function getStartingTierLabel(tier: StartingTier): string {
    return STARTING_TIER_LABELS[tier];
}
