import type { AIEmployeeCounts } from '$lib/game/types';

export type AITier = 'assistant' | 'worker' | 'manager' | 'executive';
export type AIEmployeeTier = keyof AIEmployeeCounts;

export interface AITierConfig {
    name: string;
    availableFrom: number;
    matureFrom: number;
    baseAnnualCost: number;
    humanEquivalent: number;
    reliability: (year: number) => number;
    capabilities: string[];
}

export interface AIWorkforceTier {
    tierKey: AITier;
    employeeKey: AIEmployeeTier;
    label: string;
    availableFrom: number;
}

const AI_TIER_EMPLOYEE_KEYS: Record<AITier, AIEmployeeTier> = {
    assistant: 'assistants',
    worker: 'workers',
    manager: 'managers',
    executive: 'executives'
};

const AI_TIER_LABELS: Record<AITier, string> = {
    assistant: 'AI Assistants',
    worker: 'AI Workers',
    manager: 'AI Managers',
    executive: 'AI Executives'
};

function createAIWorkforceTier(tierKey: AITier): AIWorkforceTier {
    return {
        tierKey,
        employeeKey: AI_TIER_EMPLOYEE_KEYS[tierKey],
        label: AI_TIER_LABELS[tierKey],
        availableFrom: AI_TIERS[tierKey].availableFrom
    };
}

export const AI_TIERS: Record<AITier, AITierConfig> = {
    assistant: {
        name: 'AI Assistant',
        availableFrom: 2024,
        matureFrom: 2027,
        baseAnnualCost: 1_000,
        humanEquivalent: 0.5,
        reliability: (year) => Math.min(0.95, 0.8 + (year - 2024) * 0.05),
        capabilities: ['writing', 'research', 'basic_analysis', 'scheduling']
    },
    worker: {
        name: 'AI Worker',
        availableFrom: 2027,
        matureFrom: 2032,
        baseAnnualCost: 4_000,
        humanEquivalent: 1,
        reliability: (year) => Math.min(0.98, 0.85 + (year - 2027) * 0.03),
        capabilities: ['customer_service', 'data_entry', 'coding', 'design', 'accounting']
    },
    manager: {
        name: 'AI Manager',
        availableFrom: 2035,
        matureFrom: 2040,
        baseAnnualCost: 12_000,
        humanEquivalent: 3,
        reliability: (year) => Math.min(0.99, 0.9 + (year - 2035) * 0.02),
        capabilities: ['project_management', 'resource_allocation', 'performance_tracking']
    },
    executive: {
        name: 'AI Executive',
        availableFrom: 2037,
        matureFrom: 2045,
        baseAnnualCost: 40_000,
        humanEquivalent: 10,
        reliability: (year) => Math.min(0.995, 0.85 + (year - 2037) * 0.02),
        capabilities: ['strategy', 'ma_analysis', 'market_positioning', 'crisis_management']
    }
};

export const AI_TIER_KEYS = Object.keys(AI_TIERS) as AITier[];

export const AI_EQUIVALENT_WEIGHTS = {
    assistants: AI_TIERS.assistant.humanEquivalent,
    workers: AI_TIERS.worker.humanEquivalent,
    managers: AI_TIERS.manager.humanEquivalent,
    executives: AI_TIERS.executive.humanEquivalent
} as const;

export const AI_WORKFORCE_TIERS = AI_TIER_KEYS.map(createAIWorkforceTier);

export function getAIAnnualCost(tier: AITier, gameYear: number): number {
    const config = AI_TIERS[tier];
    const yearsAvailable = Math.max(0, gameYear - config.availableFrom);
    return config.baseAnnualCost * Math.pow(0.85, yearsAvailable);
}

export function getAIMonthlyCost(tier: AITier, gameYear: number): number {
    return getAIAnnualCost(tier, gameYear) / 12;
}
