// Tech tree structure and R&D application
// Phase 2: Basic structure only. Full milestone catalog in Phase 5.

import type { Company, MacroState } from './types';

export type TechCategory =
    | 'ai'
    | 'robotics'
    | 'energy'
    | 'biotech'
    | 'neurotech'
    | 'quantum'
    | 'space'
    | 'economic';

export interface TechEffect {
    type: 'tam_multiply' | 'tam_collapse' | 'unlock_capability' | 'macro_change';
    target?: string;
    factor?: number;
    capability?: string;
    macroField?: string;
    macroValue?: number;
}

export interface TechMilestone {
    id: string;
    name: string;
    category: TechCategory;
    description: string;
    prerequisites: string[];
    baseUnlockYear: number;
    variance: number;                      // +/- years of randomness
    globalProgress: number;                // 0-100
    effects: TechEffect[];
}

// Basic milestone catalog (key milestones only - full catalog in Phase 5)
export const TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'advanced_llms',
        name: 'Advanced LLMs',
        category: 'ai',
        description: 'Advanced large language models enable AI assistants',
        prerequisites: [],
        baseUnlockYear: 2024,
        variance: 0,
        globalProgress: 100, // Already achieved
        effects: [{ type: 'unlock_capability', capability: 'ai_assistants' }],
    },
    {
        id: 'ai_workers_viable',
        name: 'AI Workers Viable',
        category: 'ai',
        description: 'AI workers become economically viable',
        prerequisites: ['advanced_llms'],
        baseUnlockYear: 2027,
        variance: 2,
        globalProgress: 0,
        effects: [
            { type: 'unlock_capability', capability: 'ai_workers' },
            { type: 'tam_multiply', target: 'ai_ml', factor: 2 },
        ],
    },
    {
        id: 'agi',
        name: 'AGI',
        category: 'ai',
        description: 'Artificial General Intelligence achieved',
        prerequisites: ['ai_workers_viable'],
        baseUnlockYear: 2037,
        variance: 5,
        globalProgress: 0,
        effects: [
            { type: 'unlock_capability', capability: 'ai_managers' },
            { type: 'tam_multiply', target: 'ai_ml', factor: 5 },
        ],
    },
    {
        id: 'singularity',
        name: 'The Singularity',
        category: 'ai',
        description: 'Technological singularity reached',
        prerequisites: ['agi'],
        baseUnlockYear: 2048,
        variance: 7,
        globalProgress: 0,
        effects: [{ type: 'macro_change', macroField: 'singularityReached', macroValue: 1 }],
    },
];

/**
 * Apply R&D investment to a tech milestone
 */
export function applyRDInvestment(
    company: Company,
    rdSpend: number,
    targetMilestone: string,
    macro: MacroState
): void {
    const milestone = TECH_MILESTONES.find(m => m.id === targetMilestone);
    if (!milestone) return;

    // Check prerequisites
    const prereqsMet = milestone.prerequisites.every(
        p => company.techState.unlockedMilestones.includes(p) ||
             macro.achievedMilestones.includes(p)
    );
    if (!prereqsMet) return;

    // Calculate progress: $10M = 1% progress
    const baseCost = 10_000_000;
    const progressIncrement = (rdSpend / baseCost) * company.techState.rdEfficiency;

    const currentProgress = company.techState.milestoneProgress.get(targetMilestone) || 0;
    const newProgress = Math.min(100, currentProgress + progressIncrement);
    company.techState.milestoneProgress.set(targetMilestone, newProgress);

    // First mover bonus if unlocked before global
    if (newProgress >= 100 && milestone.globalProgress < 100) {
        company.techState.unlockedMilestones.push(targetMilestone);
        company.techState.firstMoverBonuses.set(targetMilestone, 0.2); // 20% advantage
    }

    // Track cumulative R&D spend
    company.techState.cumulativeRDSpend += rdSpend;
}

/**
 * Advance global tech progress
 * Called daily in simulation
 */
export function advanceGlobalTech(macro: MacroState, gameDate: Date): void {
    const gameYear = gameDate.getFullYear();

    for (const milestone of TECH_MILESTONES) {
        if (macro.achievedMilestones.includes(milestone.id)) continue;

        const prereqsMet = milestone.prerequisites.every(
            p => macro.achievedMilestones.includes(p)
        );
        if (!prereqsMet) continue;

        // Progress toward expected year
        const yearsUntilExpected = milestone.baseUnlockYear - gameYear;
        const targetProgress = Math.max(0, Math.min(100, 100 - (yearsUntilExpected * 20)));

        const randomAdjustment = (Math.random() - 0.5) * 5;
        const progressDelta = (targetProgress - milestone.globalProgress) * 0.01 + randomAdjustment;

        milestone.globalProgress = Math.max(0, Math.min(100,
            milestone.globalProgress + progressDelta
        ));

        if (milestone.globalProgress >= 100) {
            macro.achievedMilestones.push(milestone.id);
            // Apply global effects (will be implemented in Phase 5)
        }
    }
}

/**
 * Get milestone by ID
 */
export function getMilestone(id: string): TechMilestone | undefined {
    return TECH_MILESTONES.find(m => m.id === id);
}
