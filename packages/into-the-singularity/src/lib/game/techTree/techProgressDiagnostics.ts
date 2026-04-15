import type { MacroState } from '../types';
import type { TechMilestone } from './techTreeMilestonesTypes';
import {
    daysSinceLatestPrereq,
    effectiveGlobalProgressEarliestSimulationDay,
    effectiveMinDaysAfterPrereq,
    monthlyMajorGlobalTechUnlockAllows
} from './techProgress';
import { prerequisitesMetForMacro } from './techTreePrerequisites';

/**
 * Explains why lowering `difficulty` may not speed global tech: progress and achievements also depend on
 * `globalProgressEarliestSimulationDay` (tick index), `minDaysAfterPrereq` (calendar after prereqs),
 * `achievedMilestoneDates` completeness, and the daily unlock budget — none of which use `difficulty`.
 *
 * "No milestones after ~20XX" is usually **not** a calendar-year check in code (there is none on
 * `currentDate`). The in-game year is a **correlate** of how many ticks have run and which gates are
 * still open. Cross-category stalls share the same mechanics:
 *
 * - **Long `minDaysAfterPrereq` everywhere** — energy, materials, quantum, biotech, robotics, AI,
 *   neurotech, and space all use multi-month waits between prereq achievement and global unlock (see
 *   `techTreeData/`).
 *   Reducing space-only numbers does not shorten waits on other branches.
 * - **DAG bottlenecks** — e.g. `mars_colony` needs fusion and humanoid milestones; until *every*
 *   prerequisite is globally achieved, that milestone (and dependents) never appear as eligible.
 * - **100% + gates** — milestones at 100% wait for min-days and/or tick index; missing
 *   `achievedMilestoneDates` for any prerequisite makes `daysSinceLatestPrereq` null → **permanent**
 *   block for that milestone (`techProgress.ts` / `recordGlobalMilestoneAchievement`).
 * - **Daily unlock cap** — `maxGlobalMilestoneUnlocksPerDay` can hold several nodes at 99.99% until
 *   later days (`techTree.ts`).
 * - **Monthly major cap** — at most one major global milestone per **calendar month** (UTC), excluding
 *   `advanced_llms` (`monthlyMajorGlobalTechUnlockAllows` in `techProgress.ts`). Early-game also
 *   enforces a minimum day gap after the previous major; once achievement count is high enough that
 *   gap is not applied (pacing is from progress, prereq waits, and the daily unlock budget).
 * - **Parallel frontier damp** — when many milestones grind 0→100% at once, per-branch daily gain is
 *   scaled down (`computeParallelFrontierDamp` in `techTree.ts`); tooltips use the same factor.
 * - **Difficulty exponent** — global pace uses `impulse / pow(difficulty, exponent)` so late nodes do
 *   not fall off a cliff vs early (`techProgress.ts`).
 * - **Simulation stopped** — `GameLoopService` does not tick `COMPLETED` games; policy pause freezes
 *   time for human players (`GameLoop.maybePauseForPendingPolicy`).
 *
 * Use `diagnoseGlobalTechFrontier` with `state.tickCount` and `state.currentDate` to see blockers.
 */

export interface GlobalTechMilestoneDiagnostic {
    id: string;
    achieved: boolean;
    prerequisitesMet: boolean;
    missingPrerequisites: string[];
    /** False means computeMilestoneProgressDelta returns 0 (before 100%) or cannot achieve (at 100%). */
    canAdvanceThisTick: boolean;
    /** Human-readable blockers; empty if canAdvanceThisTick or achieved. */
    blockers: string[];
    globalProgress: number;
}

function missingPrereqDatesForMinDaysGate(
    milestone: TechMilestone,
    macro: MacroState
): string[] {
    if (milestone.minDaysAfterPrereq == null || milestone.prerequisites.length === 0) return [];
    const dates = macro.achievedMilestoneDates ?? {};
    const missing: string[] = [];
    for (const p of milestone.prerequisites) {
        const iso = dates[p];
        const t = typeof iso === 'string' && iso.length > 0 ? new Date(iso).getTime() : NaN;
        if (!Number.isFinite(t)) missing.push(p);
    }
    return missing;
}

/**
 * Per-milestone snapshot for debugging “why did global tech stop?” — call with the same
 * `simulationDayIndex` as `advanceGlobalTech` (e.g. `state.tickCount`).
 */
export function diagnoseGlobalTechMilestone(
    milestone: TechMilestone,
    macro: MacroState,
    gameDate: Date,
    simulationDayIndex: number
): GlobalTechMilestoneDiagnostic {
    const achieved = macro.achievedMilestones.includes(milestone.id);
    if (achieved) {
        return {
            id: milestone.id,
            achieved: true,
            prerequisitesMet: true,
            missingPrerequisites: [],
            canAdvanceThisTick: false,
            blockers: [],
            globalProgress: milestone.globalProgress
        };
    }

    const missingPrerequisites = milestone.prerequisites.filter(p => !macro.achievedMilestones.includes(p));
    const prerequisitesMet = missingPrerequisites.length === 0;

    const blockers: string[] = [];
    if (!prerequisitesMet) {
        return {
            id: milestone.id,
            achieved: false,
            prerequisitesMet: false,
            missingPrerequisites,
            canAdvanceThisTick: false,
            blockers: [`Waiting on prerequisites: ${missingPrerequisites.join(', ')}`],
            globalProgress: milestone.globalProgress
        };
    }

    const earliestSim = effectiveGlobalProgressEarliestSimulationDay(milestone, macro);
    if (simulationDayIndex < earliestSim) {
        blockers.push(
            `Simulation day ${simulationDayIndex} < earliest ${earliestSim} (globalProgressEarliestSimulationDay gate)`
        );
    }

    const missingDates = missingPrereqDatesForMinDaysGate(milestone, macro);
    if (missingDates.length > 0) {
        blockers.push(
            `Missing achievedMilestoneDates for prerequisites (blocks min-days math): ${missingDates.join(', ')}`
        );
    }

    const minEff = effectiveMinDaysAfterPrereq(milestone, macro);
    if (minEff > 0 && milestone.globalProgress >= 100) {
        const d = daysSinceLatestPrereq(milestone, macro, gameDate);
        if (d === null) {
            blockers.push('minDaysAfterPrereq active but days-since-prereq is unknown (missing dates?)');
        } else if (d < minEff) {
            blockers.push(
                `minDaysAfterPrereq: ${d.toFixed(1)} / ${minEff} in-game days since latest prerequisite achievement`
            );
        }
    }

    if (milestone.globalProgress >= 99.99 && milestone.globalProgress < 100) {
        blockers.push(
            'At 99.99% — likely hit daily global milestone unlock cap; another milestone may be consuming the budget'
        );
    }

    if (
        milestone.globalProgress >= 100 &&
        !monthlyMajorGlobalTechUnlockAllows(macro, milestone.id, gameDate)
    ) {
        blockers.push(
            `Monthly major global tech cap (1 per calendar month UTC; current month already has an unlock)`
        );
    }

    const canAdvanceThisTick = blockers.length === 0;

    return {
        id: milestone.id,
        achieved: false,
        prerequisitesMet: true,
        missingPrerequisites: [],
        canAdvanceThisTick,
        blockers,
        globalProgress: milestone.globalProgress
    };
}

/** All non-achieved milestones with prerequisites met, sorted by fewest blockers then catalog order. */
export function diagnoseGlobalTechFrontier(
    macro: MacroState,
    catalog: readonly TechMilestone[],
    gameDate: Date,
    simulationDayIndex: number
): GlobalTechMilestoneDiagnostic[] {
    const out: GlobalTechMilestoneDiagnostic[] = [];
    for (const m of catalog) {
        if (macro.achievedMilestones.includes(m.id)) continue;
        if (!prerequisitesMetForMacro(m, macro)) continue;
        out.push(diagnoseGlobalTechMilestone(m, macro, gameDate, simulationDayIndex));
    }
    return out.sort((a, b) => {
        const ac = a.canAdvanceThisTick ? 0 : 1;
        const bc = b.canAdvanceThisTick ? 0 : 1;
        if (ac !== bc) return ac - bc;
        return a.id.localeCompare(b.id);
    });
}
