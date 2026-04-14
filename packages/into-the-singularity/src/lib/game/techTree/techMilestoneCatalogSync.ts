import type { MacroState } from '../types';
import type { TechMilestone } from './techTreeMilestonesTypes';
import { TECH_MILESTONES } from './techTreeMilestonesData';

const BASELINE_TECH_MILESTONES = structuredClone(TECH_MILESTONES);

/**
 * The game loop advances global progress on the module-level TECH_MILESTONES catalog. Persisted
 * `gameState.techMilestones` holds per-save globalProgress; merge it after load so ticks continue
 * from saved values instead of resetting to data-file defaults.
 */
export function applySavedGlobalProgressToTechCatalog(saved: readonly TechMilestone[] | undefined | null): void {
    if (!saved?.length) return;
    const byId = new Map(saved.map(m => [m.id, m]));
    for (const m of TECH_MILESTONES) {
        const s = byId.get(m.id);
        if (s != null && typeof s.globalProgress === 'number' && Number.isFinite(s.globalProgress)) {
            const merged = Math.max(m.globalProgress, s.globalProgress);
            m.globalProgress = Math.max(0, Math.min(100, merged));
        }
    }
}

/** Deep copy of the live catalog for JSON persistence; globalProgress must round-trip through saves. */
export function snapshotTechMilestoneCatalogForSave(): TechMilestone[] {
    return structuredClone(TECH_MILESTONES);
}

/** Immutable-baseline snapshot for initializing new games. */
export function snapshotBaselineTechMilestoneCatalogForNewGame(): TechMilestone[] {
    return structuredClone(BASELINE_TECH_MILESTONES);
}

/** Reset live module catalog to data-file defaults (new game boundary). */
export function resetLiveTechMilestoneCatalogToBaseline(): void {
    const byId = new Map(BASELINE_TECH_MILESTONES.map(m => [m.id, m]));
    for (const m of TECH_MILESTONES) {
        const baseline = byId.get(m.id);
        if (!baseline) continue;
        m.globalProgress = Math.max(0, Math.min(100, baseline.globalProgress));
    }
}

/**
 * Single entry point when a milestone becomes globally achieved: updates `achievedMilestones` and
 * `achievedMilestoneDates[id]` together. Min-days and other gating read `achievedMilestoneDates`;
 * pushing to `achievedMilestones` without a date is a bug — use this instead of mutating the array.
 */
export function recordGlobalMilestoneAchievement(macro: MacroState, milestoneId: string, achievementDate: Date): void {
    if (!macro.achievedMilestoneDates) macro.achievedMilestoneDates = {};
    if (!macro.achievedMilestones.includes(milestoneId)) {
        macro.achievedMilestones.push(milestoneId);
    }
    macro.achievedMilestoneDates[milestoneId] = achievementDate.toISOString();
}

/** Ids present in `achievedMilestones` but missing or invalid in `achievedMilestoneDates`. */
export function achievedMilestoneDateInvariantViolations(macro: MacroState): string[] {
    const dates = macro.achievedMilestoneDates ?? {};
    const bad: string[] = [];
    for (const id of macro.achievedMilestones ?? []) {
        const v = dates[id];
        const t = typeof v === 'string' && v.length > 0 ? new Date(v).getTime() : NaN;
        if (!v || !Number.isFinite(t)) {
            bad.push(id);
        }
    }
    return bad;
}

/**
 * Older saves may have achievedMilestoneIds without achievedMilestoneDates entries. Min-days gating
 * then returns null for days-since-prereq and milestones can stick at 100% without unlocking.
 * Invalid ISO strings behave like missing dates. Fill missing/invalid with fallback (typically
 * config startDate — a conservative lower bound so min-days gates can clear once progress reaches 100%).
 * New code should use `recordGlobalMilestoneAchievement` so backfill is only needed for legacy blobs.
 */
export function backfillAchievedMilestoneDates(macro: MacroState, fallbackDate: Date): void {
    if (!macro.achievedMilestones?.length) return;
    if (!macro.achievedMilestoneDates) macro.achievedMilestoneDates = {};
    const iso = fallbackDate.toISOString();
    for (const id of macro.achievedMilestones) {
        const v = macro.achievedMilestoneDates[id];
        const t = typeof v === 'string' && v.length > 0 ? new Date(v).getTime() : NaN;
        if (!v || !Number.isFinite(t)) {
            macro.achievedMilestoneDates[id] = iso;
        }
    }
}
