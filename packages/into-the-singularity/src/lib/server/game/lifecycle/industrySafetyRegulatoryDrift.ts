/**
 * Yearly macro feedback: industry-aggregate safety score drifts that industry's
 * regulatory environment.
 *
 *   - High industry-average safetyScore → regulatory environment loosens
 *     (companies who collectively self-regulate earn looser government oversight).
 *   - Low industry-average safetyScore → regulatory environment tightens.
 *
 * Drift magnitude is capped at ±0.02 per year. Industries with no active
 * companies are skipped (we never invent regulation out of nothing).
 *
 * This makes the safety lever socially strategic, not merely defensive: if
 * everyone in the industry races on capability and neglects safety, the whole
 * industry pays a regulatory tax even on companies that have no individual
 * incidents.
 */

import type { GameState, Industry } from '#lib/game/types.js';

/** Center of the safety distribution where drift = 0. */
export const INDUSTRY_SAFETY_REGULATORY_DRIFT_CENTER = 35;
/** Per-year cap on absolute drift magnitude. */
export const INDUSTRY_SAFETY_REGULATORY_DRIFT_CAP = 0.02;
/** Linear scaling from (center - avgSafety) to drift, before clamping. */
export const INDUSTRY_SAFETY_REGULATORY_DRIFT_SLOPE =
    INDUSTRY_SAFETY_REGULATORY_DRIFT_CAP / INDUSTRY_SAFETY_REGULATORY_DRIFT_CENTER;

interface IndustrySafetyAverages {
    averages: Map<Industry, number>;
    counts: Map<Industry, number>;
}

export function computeIndustrySafetyAverages(state: GameState): IndustrySafetyAverages {
    const sums = new Map<Industry, number>();
    const counts = new Map<Industry, number>();
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        const ind = company.industry;
        sums.set(ind, (sums.get(ind) ?? 0) + (company.safetyScore ?? 0));
        counts.set(ind, (counts.get(ind) ?? 0) + 1);
    }
    const averages = new Map<Industry, number>();
    for (const [ind, sum] of sums) {
        const count = counts.get(ind) ?? 1;
        averages.set(ind, sum / count);
    }
    return { averages, counts };
}

export function safetyDriftForAverage(avgSafety: number): number {
    const raw = (INDUSTRY_SAFETY_REGULATORY_DRIFT_CENTER - avgSafety) * INDUSTRY_SAFETY_REGULATORY_DRIFT_SLOPE;
    return Math.max(-INDUSTRY_SAFETY_REGULATORY_DRIFT_CAP, Math.min(INDUSTRY_SAFETY_REGULATORY_DRIFT_CAP, raw));
}

interface IndustrySafetyDriftResult {
    industry: Industry;
    averageSafety: number;
    drift: number;
    previous: number;
    next: number;
}

/**
 * Apply one year of industry-safety → regulatory drift across the macro state.
 * Returns per-industry results for diagnostics / event logging.
 */
export function applyIndustrySafetyRegulatoryDrift(state: GameState): IndustrySafetyDriftResult[] {
    if (!state.macro?.regulatoryEnvironment) return [];
    const { averages } = computeIndustrySafetyAverages(state);
    const regEnv = state.macro.regulatoryEnvironment;
    const results: IndustrySafetyDriftResult[] = [];
    for (const [industry, avg] of averages) {
        if (!(industry in regEnv)) continue;
        const previous = regEnv[industry] ?? 0.5;
        const drift = safetyDriftForAverage(avg);
        const next = Math.max(0, Math.min(1, previous + drift));
        regEnv[industry] = next;
        results.push({ industry, averageSafety: avg, drift, previous, next });
    }
    return results;
}
