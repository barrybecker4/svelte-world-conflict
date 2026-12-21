// Tech tree structure and R&D application

import type { Company, MacroState } from '../types';
import { TECH_MILESTONES } from './techTreeMilestones';
import { RD_BASE_COST_PER_PERCENT, FIRST_MOVER_BONUS } from '../constants/gameConstants';
import type { TechMilestone } from './techTreeMilestonesTypes';
import { recordGlobalMilestoneAchievement } from './techMilestoneCatalogSync';
import {
    computeMilestoneProgressDelta,
    daysSinceLatestPrereq,
    effectiveMinDaysAfterPrereq,
    GLOBAL_MILESTONE_PROGRESS_IMPULSE_SCALE,
    laggingFrontierBonusPolicyScale,
    monthlyMajorGlobalTechUnlockAllows
} from './techProgress';
import { prerequisitesMetForCompany, prerequisitesMetForMacro } from './techTreePrerequisites';
import { applyTechMilestoneEffects } from './techTreeEffects';

export type { TechCategory, TechEffect, TechLicenseTier, TechMilestone } from './techTreeMilestones';
export {
    TECH_MILESTONES,
    TECH_CATEGORIES,
    getMilestone,
    getMilestoneRamifications,
    descriptionWithMilestoneRamifications,
    ramificationLineForEffect,
    getMilestoneUnlockStatus,
    getMilestoneProgress,
    getMilestonesByCategory
} from './techTreeMilestones';
export { calculateTechTreeLayout } from './techTreeLayout';
export { applyTechMilestoneEffects, applyTamMultiply, applyTamCollapse, applyMacroChange } from './techTreeEffects';

function canAchieveMilestoneNow(
    milestone: TechMilestone,
    macro: MacroState,
    gameDate: Date,
    _simulationDayIndex: number,
    blockedAt100Count: number
): boolean {
    if (milestone.globalProgress < 100) return false;
    if (milestone.minDaysAfterPrereq == null || milestone.prerequisites.length === 0) {
        return monthlyMajorGlobalTechUnlockAllows(macro, milestone.id, gameDate, blockedAt100Count);
    }
    const daysSince = daysSinceLatestPrereq(milestone, macro, gameDate);
    if (daysSince === null) return false;
    const minDays = effectiveMinDaysAfterPrereq(milestone, macro, blockedAt100Count);
    if (daysSince < minDays) return false;
    return monthlyMajorGlobalTechUnlockAllows(macro, milestone.id, gameDate, blockedAt100Count);
}

function tryAchieveMilestone(
    macro: MacroState,
    milestone: TechMilestone,
    gameDate: Date,
    simulationDayIndex: number,
    blockedAt100Count: number
): void {
    if (!canAchieveMilestoneNow(milestone, macro, gameDate, simulationDayIndex, blockedAt100Count)) return;

    recordGlobalMilestoneAchievement(macro, milestone.id, gameDate);
    applyTechMilestoneEffects(macro, milestone, gameDate);
}

function rdProgressIncrement(rdSpend: number, rdEfficiency: number): number {
    return (rdSpend / RD_BASE_COST_PER_PERCENT) * rdEfficiency;
}

function tryGrantFirstMoverUnlock(
    company: Company,
    milestone: TechMilestone,
    targetMilestone: string,
    newProgress: number
): void {
    if (
        newProgress < 100 ||
        milestone.globalProgress >= 100 ||
        company.techState.unlockedMilestones.includes(targetMilestone)
    ) {
        return;
    }
    company.techState.unlockedMilestones.push(targetMilestone);
    company.techState.firstMoverBonuses.set(targetMilestone, FIRST_MOVER_BONUS);
}

/**
 * Apply R&D investment to a tech milestone
 */
export function applyRDInvestment(company: Company, rdSpend: number, targetMilestone: string, macro: MacroState): void {
    const milestone = TECH_MILESTONES.find(m => m.id === targetMilestone);
    if (!milestone) {
        throw new Error(`applyRDInvestment: unknown milestone id "${targetMilestone}"`);
    }

    if (!prerequisitesMetForCompany(milestone, company, macro)) return;

    const progressIncrement = rdProgressIncrement(rdSpend, company.techState.rdEfficiency);
    const currentProgress = company.techState.milestoneProgress.get(targetMilestone) || 0;
    const newProgress = Math.min(100, currentProgress + progressIncrement);
    company.techState.milestoneProgress.set(targetMilestone, newProgress);

    tryGrantFirstMoverUnlock(company, milestone, targetMilestone, newProgress);
    company.techState.cumulativeRDSpend += rdSpend;
}

/** Extra %/day on the eligible milestone with the lowest global progress (ties: earlier in catalog). */
const LAGGING_FRONTIER_BONUS_PERCENT = 0.0085;
/** Soft cap: lagging bonus is slightly weaker at the very start, full strength once the tree has breadth. */
const LAGGING_FRONTIER_BONUS_EARLY_RAMP_ACHIEVEMENTS = 15;

function laggingFrontierBonusScale(achievedCount: number): number {
    const t = Math.min(1, achievedCount / Math.max(1, LAGGING_FRONTIER_BONUS_EARLY_RAMP_ACHIEVEMENTS));
    return Math.min(1, 0.69 + t * 0.31);
}

/**
 * Max global milestone achievements per in-game day (raised as more milestones are achieved so
 * parallel branches do not queue indefinitely at 99.99% while the tree is wide).
 */
const MAX_GLOBAL_MILESTONE_UNLOCKS_PER_DAY_CAP = 3;
/** +1 unlock slot per this many achieved milestones (first slot always available). */
const UNLOCK_BUDGET_EXTRA_EVERY_N_ACHIEVEMENTS = 16;

const PARALLEL_FRONTIER_DAMP_MIN = 0.35;
const PARALLEL_FRONTIER_DAMP_POWER = 0.28;
const LATE_GAME_PARALLEL_FRONTIER_DAMP_MIN = 0.75;
const DEEP_LATE_GAME_PARALLEL_FRONTIER_DAMP_MIN = 0.85;
const LATE_GAME_PARALLEL_FRONTIER_DAMP_START_ACHIEVEMENTS = 14;
const LATE_GAME_PARALLEL_FRONTIER_DAMP_MAX_GRINDING = 10;
/** Extra multiplier on parallel damp while achievement count is low (many open frontiers, soft early throttle). */
const EARLY_PARALLEL_BREADTH_SLOWDOWN_START = 10;

function earlyParallelBreadthSlowdown(achievedCount: number): number {
    if (achievedCount >= EARLY_PARALLEL_BREADTH_SLOWDOWN_START) return 1;
    return Math.min(1, 0.88 + achievedCount * 0.014);
}

/**
 * When many milestones are grinding 0→100% global progress at once, damp each branch so the opening
 * years do not unlock half the tree; when few frontiers remain open, damp → 1 (mid/late pacing recovers).
 */
export function computeParallelFrontierDamp(
    macro: MacroState,
    milestoneCatalog: readonly TechMilestone[],
    simulationDayIndex: number
): number {
    let grinding = 0;
    for (const m of milestoneCatalog) {
        if (macro.achievedMilestones.includes(m.id)) continue;
        if (!prerequisitesMetForMacro(m, macro)) continue;
        if (m.globalProgress >= 100) continue;
        grinding++;
    }
    const raw = 1 / Math.pow(Math.max(1, grinding), PARALLEL_FRONTIER_DAMP_POWER);
    const achievedCount = macro.achievedMilestones?.length ?? 0;
    let lateGameFloor = PARALLEL_FRONTIER_DAMP_MIN;
    if (
        achievedCount >= LATE_GAME_PARALLEL_FRONTIER_DAMP_START_ACHIEVEMENTS &&
        grinding <= LATE_GAME_PARALLEL_FRONTIER_DAMP_MAX_GRINDING
    ) {
        lateGameFloor =
            achievedCount >= 24 ? DEEP_LATE_GAME_PARALLEL_FRONTIER_DAMP_MIN : LATE_GAME_PARALLEL_FRONTIER_DAMP_MIN;
    }
    let damp = Math.max(lateGameFloor, Math.min(1, raw));
    damp *= earlyParallelBreadthSlowdown(achievedCount);
    return Math.min(1, damp);
}

function maxGlobalMilestoneUnlocksPerDay(macro: MacroState): number {
    const n = macro.achievedMilestones?.length ?? 0;
    return Math.min(
        MAX_GLOBAL_MILESTONE_UNLOCKS_PER_DAY_CAP,
        Math.max(1, 1 + Math.floor(n / UNLOCK_BUDGET_EXTRA_EVERY_N_ACHIEVEMENTS))
    );
}

function applyLaggingFrontierBonus(
    milestoneCatalog: readonly TechMilestone[],
    macro: MacroState,
    gameDate: Date,
    simulationDayIndex: number,
    unlockBudget: { remaining: number },
    parallelFrontierDampFactor: number
): void {
    if (!Number.isFinite(simulationDayIndex)) return;

    let pick: { milestone: TechMilestone; index: number } | null = null;
    for (let i = 0; i < milestoneCatalog.length; i++) {
        const milestone = milestoneCatalog[i];
        if (macro.achievedMilestones.includes(milestone.id)) continue;
        if (!prerequisitesMetForMacro(milestone, macro)) continue;
        if (milestone.globalProgress >= 100) continue;
        if (
            pick === null ||
            milestone.globalProgress < pick.milestone.globalProgress ||
            (milestone.globalProgress === pick.milestone.globalProgress && i < pick.index)
        ) {
            pick = { milestone, index: i };
        }
    }
    if (pick === null) return;

    const achievedCount = macro.achievedMilestones?.length ?? 0;
    const laggingScale = laggingFrontierBonusScale(achievedCount);
    const policyScale = laggingFrontierBonusPolicyScale(macro);
    const m = pick.milestone;
    m.globalProgress = Math.min(
        100,
        m.globalProgress +
            LAGGING_FRONTIER_BONUS_PERCENT *
                GLOBAL_MILESTONE_PROGRESS_IMPULSE_SCALE *
                parallelFrontierDampFactor *
                laggingScale *
                policyScale
    );

    if (m.globalProgress >= 100) {
        const blockedAt100Count = countBackloggedGlobalMilestones(macro, milestoneCatalog);
        if (!canAchieveMilestoneNow(m, macro, gameDate, simulationDayIndex, blockedAt100Count)) {
            // Keep blocked milestones visibly near-ready without accumulating hard 100% stalls.
            m.globalProgress = 99.99;
            return;
        }
        if (unlockBudget.remaining > 0) {
            tryAchieveMilestone(macro, m, gameDate, simulationDayIndex, blockedAt100Count);
            unlockBudget.remaining -= 1;
        } else {
            m.globalProgress = 99.99;
        }
    }
}

function stepGlobalMilestoneProgress(
    milestone: TechMilestone,
    milestoneCatalog: readonly TechMilestone[],
    macro: MacroState,
    gameDate: Date,
    simulationDayIndex: number,
    unlockBudget: { remaining: number },
    parallelFrontierDampFactor: number
): void {
    if (milestone.globalProgress >= 100) {
        const blockedAt100Count = countBackloggedGlobalMilestones(macro, milestoneCatalog);
        if (canAchieveMilestoneNow(milestone, macro, gameDate, simulationDayIndex, blockedAt100Count)) {
            if (unlockBudget.remaining > 0) {
                tryAchieveMilestone(macro, milestone, gameDate, simulationDayIndex, blockedAt100Count);
                unlockBudget.remaining -= 1;
            } else {
                milestone.globalProgress = 99.99;
            }
        }
        return;
    }

    const progressDelta = computeMilestoneProgressDelta(
        milestone,
        macro,
        gameDate,
        simulationDayIndex,
        parallelFrontierDampFactor
    );
    milestone.globalProgress = Math.max(0, Math.min(100, milestone.globalProgress + progressDelta));

    if (milestone.globalProgress >= 100) {
        const blockedAt100Count = countBackloggedGlobalMilestones(macro, milestoneCatalog);
        if (!canAchieveMilestoneNow(milestone, macro, gameDate, simulationDayIndex, blockedAt100Count)) {
            // Keep blocked milestones visibly near-ready without accumulating hard 100% stalls.
            milestone.globalProgress = 99.99;
            return;
        }
        if (unlockBudget.remaining > 0) {
            tryAchieveMilestone(macro, milestone, gameDate, simulationDayIndex, blockedAt100Count);
            unlockBudget.remaining -= 1;
        } else {
            milestone.globalProgress = 99.99;
        }
    }
}

function countBackloggedGlobalMilestones(macro: MacroState, milestoneCatalog: readonly TechMilestone[]): number {
    let count = 0;
    for (const milestone of milestoneCatalog) {
        if (macro.achievedMilestones.includes(milestone.id)) continue;
        if (milestone.globalProgress < 99.99) continue;
        count++;
    }
    return count;
}

/** Prefer singularity-critical branches so side trees do not starve endgame unlocks for years. */
const SINGULARITY_CRITICAL_MILESTONE_IDS = new Set([
    'ai_workers_viable',
    'multimodal_agents',
    'proto_agi',
    'agi',
    'asi',
    'fusion_net_gain',
    'fusion_commercial_magnets',
    'fusion_1_percent',
    'solid_state_batteries_sustainable',
    'fusion_10_percent',
    'fusion_40_percent',
    'solar_orbital_power',
    'energy_free',
    'quantum_10_qubits',
    'quantum_100_qubits',
    'quantum_1000_qubits',
    'consumer_bci',
    'cognitive_enhancement',
    'memory_expansion',
    'consciousness_upload',
    'singularity',
    'graphene_industrial'
]);

function singularityCriticalSortKey(milestone: TechMilestone): number {
    return SINGULARITY_CRITICAL_MILESTONE_IDS.has(milestone.id) ? 0 : 1;
}

/**
 * Advance global tech progress
 * Called daily in simulation
 */
export function advanceGlobalTech(
    macro: MacroState,
    gameDate: Date,
    milestoneCatalog: readonly TechMilestone[] = TECH_MILESTONES,
    simulationDayIndex: number = Number.POSITIVE_INFINITY
): void {
    const parallelFrontierDampFactor = Number.isFinite(simulationDayIndex)
        ? computeParallelFrontierDamp(macro, milestoneCatalog, simulationDayIndex)
        : 1;
    const unlockBudget = { remaining: maxGlobalMilestoneUnlocksPerDay(macro) };
    const eligible = milestoneCatalog
        .map((milestone, index) => ({ milestone, index }))
        .filter(
            ({ milestone }) =>
                !macro.achievedMilestones.includes(milestone.id) && prerequisitesMetForMacro(milestone, macro)
        )
        .sort((a, b) => {
            const crit = singularityCriticalSortKey(a.milestone) - singularityCriticalSortKey(b.milestone);
            return crit !== 0 ? crit : a.index - b.index;
        });
    for (const { milestone } of eligible) {
        stepGlobalMilestoneProgress(
            milestone,
            milestoneCatalog,
            macro,
            gameDate,
            simulationDayIndex,
            unlockBudget,
            parallelFrontierDampFactor
        );
    }
    applyLaggingFrontierBonus(
        milestoneCatalog,
        macro,
        gameDate,
        simulationDayIndex,
        unlockBudget,
        parallelFrontierDampFactor
    );
}
