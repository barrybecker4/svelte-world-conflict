/**
 * Safety-research investment + score decay model.
 *
 * The player allocates a percentage of weekly R&D spend (via
 * `WeeklyBudget.rdSafetyShare`) to safety research. The safety bucket does NOT
 * advance milestone progress, product quality, or patent unlocks; instead it
 * builds an exponentially decaying `Company.safetyScore` (0..100) that
 * dampens incident-event probability and severity, and feeds an
 * industry-aggregate macro feedback that drifts `regulatoryEnvironment`.
 *
 * The decay applies every weekly tick regardless of whether there was any
 * safety spend that week, so neglecting safety bleeds the score back to zero.
 */

import type { Company } from '#lib/game/types.js';

/** Half-life of the safety-score stock when no further safety investment is made. */
export const SAFETY_SCORE_HALF_LIFE_WEEKS = 12;
/** 1 − 0.5^(1/12); per-week multiplicative retention factor's complement. */
export const SAFETY_SCORE_WEEKLY_DECAY_RATE = 1 - Math.pow(0.5, 1 / SAFETY_SCORE_HALF_LIFE_WEEKS);

/**
 * Score increment per dollar of safety-bucket R&D spend.
 *
 * Tuned so a company spending ~$2M/week of safety research saturates at score
 * ≈ 50 in steady state (where weekly decay equals weekly increment), and
 * ~$5M/week saturates near the 100 cap. Steady-state score satisfies
 *   score_eq = increment / decayRate.
 */
export const SAFETY_SCORE_INCREMENT_PER_DOLLAR = 1.5e-6;

/** Hard cap on `safetyScore`. */
export const SAFETY_SCORE_MAX = 100;

/**
 * Apply one weekly tick of safety-score evolution to the company.
 * Pure function on the company state — no event log writes, no macro updates.
 *
 * Sequence:
 *   1. Decay the existing `safetyScore` by the weekly decay rate.
 *   2. Add the dollar-scaled increment from this week's safety bucket.
 *   3. Clamp into `[0, SAFETY_SCORE_MAX]`.
 *   4. Accumulate into `cumulativeSafetyResearch` for ledger / audits.
 *
 * Returns the new `safetyScore` value (also written to the company).
 */
export function applySafetyScoreWeeklyUpdate(company: Company, weeklyRDSafety: number): number {
    const previous = Number.isFinite(company.safetyScore) ? (company.safetyScore as number) : 0;
    const decayed = previous * (1 - SAFETY_SCORE_WEEKLY_DECAY_RATE);
    const safeSpend = Number.isFinite(weeklyRDSafety) && weeklyRDSafety > 0 ? weeklyRDSafety : 0;
    const increment = safeSpend * SAFETY_SCORE_INCREMENT_PER_DOLLAR;
    const next = Math.max(0, Math.min(SAFETY_SCORE_MAX, decayed + increment));
    company.safetyScore = next;

    if (safeSpend > 0) {
        company.cumulativeSafetyResearch = (company.cumulativeSafetyResearch ?? 0) + safeSpend;
    }

    return next;
}

/**
 * Severity multiplier applied to safety-incident events that target this
 * company. Higher safety score → smaller multiplier (bounded below so even
 * perfect safety does not fully immunize, otherwise the lever becomes
 * dominant).
 *
 *   score 0   → 1.0  (full severity)
 *   score 50  → ~0.55
 *   score 100 → 0.25 (floor)
 */
export const SAFETY_INCIDENT_SEVERITY_FLOOR = 0.25;

export function safetyIncidentSeverityMultiplier(safetyScore: number): number {
    if (!Number.isFinite(safetyScore) || safetyScore <= 0) return 1.0;
    const clampedScore = Math.min(safetyScore, SAFETY_SCORE_MAX);
    const dampingRange = 1.0 - SAFETY_INCIDENT_SEVERITY_FLOOR;
    const value = 1.0 - dampingRange * (clampedScore / SAFETY_SCORE_MAX);
    return Math.max(SAFETY_INCIDENT_SEVERITY_FLOOR, Math.min(1.0, value));
}

/**
 * Probability multiplier on incident-event rolls. Same scaling as severity but
 * with a more aggressive floor: high-safety companies still face some baseline
 * risk (from external factors / black swans), the lever is not invincibility.
 */
export const SAFETY_INCIDENT_PROBABILITY_FLOOR = 0.2;

export function safetyIncidentProbabilityMultiplier(safetyScore: number): number {
    if (!Number.isFinite(safetyScore) || safetyScore <= 0) return 1.0;
    const clampedScore = Math.min(safetyScore, SAFETY_SCORE_MAX);
    const dampingRange = 1.0 - SAFETY_INCIDENT_PROBABILITY_FLOOR;
    const value = 1.0 - dampingRange * (clampedScore / SAFETY_SCORE_MAX);
    return Math.max(SAFETY_INCIDENT_PROBABILITY_FLOOR, Math.min(1.0, value));
}
