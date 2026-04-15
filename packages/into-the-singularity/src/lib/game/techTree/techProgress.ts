import type { MacroState } from '../types';
import { MIN_POLICY_TECH_MULTIPLIER } from '../policy/policyEffects';
import type { TechCategory } from './techTreeMilestonesTypes';
import type { TechMilestone } from './techTreeMilestonesTypes';

/**
 * Upper bound on per-category `techProgressMultiplier` when computing daily / expected global
 * milestone progress (above policy-apply max 1.5 so edge or legacy macro values behave consistently).
 */
const MAX_DAILY_CATEGORY_TECH_MULTIPLIER = 1.6;

/**
 * Floors combined event influence so stacked crises still leave meaningful global progress (see
 * `combinedTechProgressEventFactor` — geometric mean avoids multiplicative collapse).
 */
const MIN_COMBINED_TECH_EVENT_FACTOR = 0.28;
/**
 * `impulse / difficulty` makes late milestones (difficulty ~30) grind far longer than early (~10) even
 * with cumulative momentum. Use a sublinear divisor so hard nodes stay slower than easy ones, but
 * the spread is compressed (late does not fall off a cliff vs early).
 */
const GLOBAL_PROGRESS_DIFFICULTY_EXPONENT = 0.88;
/** Caps per-milestone daily gain so macro multipliers cannot sprint 0→100 in a handful of days. */
const MAX_DAILY_GLOBAL_MILESTONE_PROGRESS = 0.26;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Whole days since config startDate for the current simulation calendar day. */
export function simulationDayIndexFromStart(startDate: Date, gameDate: Date): number {
    const ms = gameDate.getTime() - startDate.getTime();
    return Math.max(0, Math.floor(ms / MS_PER_DAY));
}

/**
 * Scales (impulse / difficulty) into typical daily globalProgress increment.
 *
 * **Why lowering only `DAILY_PROGRESS_BASE_SCALE` / early ramp often feels “not enough” early:**
 * every eligible milestone gets a full daily delta (`advanceGlobalTech` loops the whole catalog), so
 * aggregate breakthroughs per month scale with **how many branches are open** — not just this scalar.
 * Easy milestones also have **low `difficulty`**, so `impulse / difficulty` stays high. The lagging
 * frontier bonus (`techTree.ts`) nudges the lowest-progress eligible node.
 *
 * **`EARLY_TECH_IMPULSE_RAMP_ACHIEVEMENTS` direction:** smaller N reaches full `earlyTechImpulseFraction`
 * sooner — i.e. it **speeds** the transition out of the early penalty if you lower N.
 */
const DAILY_PROGRESS_BASE_SCALE = 65;

/**
 * `clamp01(0.55 + gdpGrowthRate * 14)` hits **0** when growth is about −3.9% or worse. That zeros the
 * entire macro tech impulse (and feels like “tech died”). Keep a small floor so depressions slow
 * research without bricking global progress.
 */
const MIN_GDP_FACTOR_FOR_TECH_IMPULSE = 0.12;

/**
 * After `cumulativeMomentum`, multiplies impulse so the first many global achievements advance more
 * slowly than mid/late (parallel trees otherwise finish in a tight calendar band). Ramps to 1.0.
 */
const EARLY_TECH_IMPULSE_RAMP_ACHIEVEMENTS = 18;
const EARLY_TECH_IMPULSE_START_FRACTION = 0.32;

function earlyTechImpulseFraction(achievedCount: number): number {
    const t = Math.min(1, achievedCount / Math.max(1, EARLY_TECH_IMPULSE_RAMP_ACHIEVEMENTS));
    return EARLY_TECH_IMPULSE_START_FRACTION + (1 - EARLY_TECH_IMPULSE_START_FRACTION) * t;
}

/**
 * Per achieved global milestone: multiplies macro tech impulse so later milestones (higher
 * `difficulty`) do not dominate calendar time — keeps milestone completion rate from collapsing
 * as the tree advances.
 */
/** Caps the bonus at 1 + this value (e.g. 3.0 → multiplier up to 4.0×). */
const MAX_CUMULATIVE_TECH_MOMENTUM_BONUS = 3;

function cumulativeTechMomentumBonus(achievedCount: number): number {
    // Deliberately slower early curve, stronger late acceleration to avoid pre-2028 spikes and post-2031 stalls.
    const early = Math.min(achievedCount, 17) * 0.035;
    const mid = Math.min(Math.max(achievedCount - 17, 0), 10) * 0.07;
    const late = Math.max(achievedCount - 28, 0) * 0.08;
    return Math.min(MAX_CUMULATIVE_TECH_MOMENTUM_BONUS, early + mid + late);
}

/**
 * After enough global milestones, taper shared impulse so endgame tech does not converge on the same
 * calendar year regardless of policy. Ramps from 1.0 (no extra dampening) to `LATE_GAME_TECH_IMPULSE_FLOOR`.
 */
const LATE_GAME_DAMP_START_MILESTONES = 20;
const LATE_GAME_DAMP_END_MILESTONES = 48;
const LATE_GAME_TECH_IMPULSE_FLOOR = 0.88;

function lateGameTechImpulseDampening(achievedCount: number): number {
    if (achievedCount <= LATE_GAME_DAMP_START_MILESTONES) return 1;
    const span = Math.max(1, LATE_GAME_DAMP_END_MILESTONES - LATE_GAME_DAMP_START_MILESTONES);
    const t = Math.min(1, (achievedCount - LATE_GAME_DAMP_START_MILESTONES) / span);
    return 1 + (LATE_GAME_TECH_IMPULSE_FLOOR - 1) * t;
}

function clamp01(x: number): number {
    return Math.max(0, Math.min(1, x));
}

function clamp(x: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, x));
}

/** Divisor for global %/day: `pow(difficulty, exponent)` with exponent below 1 eases late-game grind. */
export function globalProgressDifficultyDivisor(difficulty: number): number {
    return Math.pow(Math.max(1, difficulty), GLOBAL_PROGRESS_DIFFICULTY_EXPONENT);
}

/**
 * Combines active black-swan / event tech modifiers. Uses the **geometric mean** of factors so several
 * independent partial penalties (e.g. 0.5 each) do not multiply toward zero like a raw product would.
 */
export function combinedTechProgressEventFactor(macro: MacroState): number {
    const factors = macro.techProgressEventFactors;
    if (!factors) return 1;
    const values = Object.values(factors).filter(v => typeof v === 'number' && Number.isFinite(v));
    if (values.length === 0) return 1;
    const n = values.length;
    const product = values.reduce((acc, v) => acc * v, 1);
    const geometricMean = Math.pow(Math.max(product, Number.MIN_VALUE), 1 / n);
    return Math.max(MIN_COMBINED_TECH_EVENT_FACTOR, geometricMean);
}

/**
 * Tight energy/planetary rules plus refusal to expand or signal outward: cumulative drag on
 * large off-world programs. When **all** listed policy outcomes match, space global %/day is
 * scaled down; later milestones (`displayOrder`) are slowed more than early ones.
 */
const EARTHBOUND_SPACE_POLICY_OUTCOMES: ReadonlyArray<readonly [decisionId: string, outcome: 'yes' | 'no']> = [
    ['tech_read_thoughts', 'no'],
    ['energy_limits', 'yes'],
    ['planetary_governance', 'yes'],
    ['terraforming', 'no'],
    ['human_sanctity', 'no'],
    ['celestial_ownership', 'no'],
    ['broadcast_presence', 'no']
];

const EARTHBOUND_SPACE_ORDER_SLOW_PER_STEP = 0.085;
const EARTHBOUND_SPACE_PROGRESS_FLOOR = 0.4;

function macroPolicyOutcome(macro: MacroState, decisionId: string): 'yes' | 'no' | undefined {
    return macro.policyDecisions?.get(decisionId)?.outcome;
}

export function earthboundSpacePolicyProgressMultiplier(macro: MacroState, milestone: TechMilestone): number {
    if (milestone.category !== 'space') return 1;
    for (const [id, expected] of EARTHBOUND_SPACE_POLICY_OUTCOMES) {
        if (macroPolicyOutcome(macro, id) !== expected) {
            return 1;
        }
    }
    const order = Math.max(0, milestone.displayOrder ?? 0);
    return Math.max(
        EARTHBOUND_SPACE_PROGRESS_FLOOR,
        1 - EARTHBOUND_SPACE_ORDER_SLOW_PER_STEP * order
    );
}

/**
 * Shared macro factors for global tech (everything except per-category regulatory × TAM stretch).
 */
function computeMacroTechImpulseCore(macro: MacroState): number {
    const gdp = macro.gdpGrowthRate ?? 0.025;
    const gdpFactor = Math.max(MIN_GDP_FACTOR_FOR_TECH_IMPULSE, clamp01(0.55 + gdp * 12));
    const aiFactor = 1 + Math.max(0, macro.aiProductivityGain ?? 0) * 2.3;
    const stabilityFactor = 0.52 + 0.38 * clamp01(macro.politicalStability ?? 0.8);
    const fearIdx = macro.fearIndex ?? 20;
    const fearFactor = 0.7 + 0.3 * (1 - clamp01(fearIdx / 100));
    const energyFactor =
        macro.energyCostMultiplier > 0 ? Math.min(1.1, 1.35 / Math.max(0.35, macro.energyCostMultiplier)) : 1;
    const humanityTa = 1 + clamp(macro.aggregateHumanityTechAcceleration, 0, 500) * 0.0025;
    const humanityOr = 1 + clamp(macro.aggregateHumanityOpenResearch, 0, 500) * 0.0018;

    const base =
        DAILY_PROGRESS_BASE_SCALE *
        gdpFactor *
        aiFactor *
        stabilityFactor *
        fearFactor *
        energyFactor *
        humanityTa *
        humanityOr;
    const n = macro.achievedMilestones?.length ?? 0;
    const cumulativeMomentum = 1 + cumulativeTechMomentumBonus(n);
    /** Extra slowdown while the world has few global breakthroughs (parallel trees still advance). Ramps to 1. */
    const firstWaveThrottle = Math.min(1, 0.85 + n * 0.04);
    const lateDamp = lateGameTechImpulseDampening(n);
    return base * cumulativeMomentum * earlyTechImpulseFraction(n) * firstWaveThrottle * lateDamp;
}

/**
 * Baseline daily tech momentum before milestone difficulty and per-milestone multipliers.
 * Category-neutral: industry regulatory/TAM and TAM do not change global tech speed (they still affect
 * markets and company economics elsewhere). Per-category policy knobs use `techProgressMultiplier`.
 */
export function computeGlobalTechImpulseForCategory(macro: MacroState, _category: TechCategory): number {
    return computeMacroTechImpulseCore(macro);
}

function requiresPrereqDatesForMinDaysGate(milestone: TechMilestone): boolean {
    return milestone.minDaysAfterPrereq != null && milestone.prerequisites.length > 0;
}

function getLatestPrereqTimeMs(
    milestone: TechMilestone,
    achievedMilestoneDates: Record<string, string> | undefined
): number | null {
    const dates = achievedMilestoneDates ?? {};
    if (requiresPrereqDatesForMinDaysGate(milestone)) {
        let latest = 0;
        for (const prereqId of milestone.prerequisites) {
            const iso = dates[prereqId];
            if (!iso) return null;
            const time = new Date(iso).getTime();
            if (!Number.isFinite(time)) return null;
            if (time > latest) latest = time;
        }
        return latest;
    }
    let latest = 0;
    for (const prereqId of milestone.prerequisites) {
        const iso = dates[prereqId];
        const time = iso ? new Date(iso).getTime() : 0;
        if (time > latest) latest = time;
    }
    return latest;
}

/** Null if min-days gating applies but a prerequisite achievement date is missing. */
export function daysSinceLatestPrereq(milestone: TechMilestone, macro: MacroState, gameDate: Date): number | null {
    const latestMs = getLatestPrereqTimeMs(milestone, macro.achievedMilestoneDates);
    if (latestMs === null) return null;
    return (gameDate.getTime() - latestMs) / MS_PER_DAY;
}

function calendarMonthKeyUtc(d: Date): string {
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Starter milestone is pre-unlocked; it does not consume the monthly major global tech cap.
 * All other global achievements count toward the cap (one per calendar month, UTC).
 */
export function milestoneIdCountsTowardMonthlyMajorGlobalCap(milestoneId: string): boolean {
    return milestoneId !== 'advanced_llms';
}

export function countMajorGlobalTechAchievementsInCalendarMonth(macro: MacroState, gameDate: Date): number {
    const currentKey = calendarMonthKeyUtc(gameDate);
    const dates = macro.achievedMilestoneDates ?? {};
    let n = 0;
    for (const id of macro.achievedMilestones ?? []) {
        if (!milestoneIdCountsTowardMonthlyMajorGlobalCap(id)) continue;
        const iso = dates[id];
        if (!iso || typeof iso !== 'string') continue;
        const t = new Date(iso).getTime();
        if (!Number.isFinite(t)) continue;
        if (calendarMonthKeyUtc(new Date(iso)) === currentKey) n++;
    }
    return n;
}

export function monthlyMajorGlobalTechUnlockAllows(
    macro: MacroState,
    milestoneId: string,
    gameDate: Date
): boolean {
    if (!milestoneIdCountsTowardMonthlyMajorGlobalCap(milestoneId)) return true;
    const unlocksThisMonth = countMajorGlobalTechAchievementsInCalendarMonth(macro, gameDate);
    if (unlocksThisMonth >= 1) return false;

    const achievedCount = macro.achievedMilestones?.length ?? 0;
    const cooldownDays = achievedCount < 16 ? 92 : achievedCount < 22 ? 58 : achievedCount < 28 ? 40 : 0;
    if (cooldownDays <= 0) return true;

    const dates = macro.achievedMilestoneDates ?? {};
    let latestMajorUnlockMs = 0;
    for (const id of macro.achievedMilestones ?? []) {
        if (!milestoneIdCountsTowardMonthlyMajorGlobalCap(id)) continue;
        const iso = dates[id];
        if (!iso || typeof iso !== 'string') continue;
        const t = new Date(iso).getTime();
        if (!Number.isFinite(t)) continue;
        if (t > latestMajorUnlockMs) latestMajorUnlockMs = t;
    }
    if (latestMajorUnlockMs <= 0) return true;
    const daysSince = (gameDate.getTime() - latestMajorUnlockMs) / MS_PER_DAY;
    return daysSince >= cooldownDays;
}

const MIN_EFFECTIVE_MIN_DAYS_AFTER_PREREQ = 28;

/**
 * Long `minDaysAfterPrereq` values (e.g. 365–580) were stacking on top of slow 0→100% grinds on hard
 * milestones, producing multi-year stretches with almost no global unlocks. Scale those waits down as
 * more milestones exist so pacing stays closer to steady.
 */
export function effectiveMinDaysAfterPrereq(milestone: TechMilestone, macro: MacroState): number {
    const raw = milestone.minDaysAfterPrereq;
    if (raw == null || milestone.prerequisites.length === 0) return 0;
    const n = macro.achievedMilestones?.length ?? 0;
    const taper = Math.min(0.62, n * 0.0145);
    const scale = Math.max(0.42, 1 - taper);
    let scaled = Math.round(raw * scale);
    // After the first unlock wave, many branches still use 100–200d literal waits; without a cap those
    // stack into years of calendar silence even while tickCount and macro move on.
    if (n >= 12) {
        const maxWait = n >= 28 ? 88 : n >= 18 ? 118 : 152;
        scaled = Math.min(scaled, maxWait);
    }
    return Math.max(MIN_EFFECTIVE_MIN_DAYS_AFTER_PREREQ, scaled);
}

/**
 * Softens large tick-index gates (`globalProgressEarliestSimulationDay`) once the world has substantial
 * tech so space and other late trees are not idle for a year+ while the calendar advances.
 * Small values (tests, per-branch lead-ins) stay literal so the same tick cannot collapse them when
 * `advanced_llms` or other roots register in `achievedMilestones`.
 */
export function effectiveGlobalProgressEarliestSimulationDay(milestone: TechMilestone, macro: MacroState): number {
    const raw = milestone.globalProgressEarliestSimulationDay;
    if (raw == null) return 0;
    if (raw < 60) {
        return raw;
    }
    const n = macro.achievedMilestones?.length ?? 0;
    const reduction = Math.min(340, Math.floor(n * 5.25));
    return Math.max(0, raw - reduction);
}

function clampNegativeDeltaWhenLockedAt100(
    milestone: TechMilestone,
    macro: MacroState,
    progressDelta: number,
    gameDate: Date
): number {
    if (milestone.globalProgress >= 100 && progressDelta < 0) {
        const minEff = effectiveMinDaysAfterPrereq(milestone, macro);
        if (minEff > 0) {
            const daysSince = daysSinceLatestPrereq(milestone, macro, gameDate);
            if (daysSince === null || daysSince < minEff) {
                return 0;
            }
        }
    }
    return progressDelta;
}

export function computeMilestoneProgressDelta(
    milestone: TechMilestone,
    macro: MacroState,
    gameDate: Date,
    simulationDayIndex: number = Number.POSITIVE_INFINITY,
    parallelFrontierDampFactor: number = 1
): number {
    if (milestone.difficulty <= 0) return 0;
    const earliestSim = effectiveGlobalProgressEarliestSimulationDay(milestone, macro);
    if (simulationDayIndex < earliestSim) {
        return 0;
    }
    if (milestone.globalProgress >= 100) {
        const minEff = effectiveMinDaysAfterPrereq(milestone, macro);
        if (minEff > 0) {
            const d = daysSinceLatestPrereq(milestone, macro, gameDate);
            if (d === null || d < minEff) return 0;
        }
    }
    const impulse = computeGlobalTechImpulseForCategory(macro, milestone.category);
    const rawDaily =
        (impulse / globalProgressDifficultyDivisor(milestone.difficulty)) *
        combinedTechProgressEventFactor(macro) *
        parallelFrontierDampFactor;
    const rawMult = macro.techProgressMultiplier?.[milestone.category] ?? 1.0;
    const categoryMultiplier = Math.max(
        MIN_POLICY_TECH_MULTIPLIER,
        Math.min(MAX_DAILY_CATEGORY_TECH_MULTIPLIER, Number.isFinite(rawMult) ? rawMult : 1.0)
    );
    const scaledBase =
        rawDaily * categoryMultiplier * earthboundSpacePolicyProgressMultiplier(macro, milestone);
    // Absolute ±0.02 jitter swamps tiny daily gains on hard milestones (stalls for decades). Cap jitter
    // relative to scaledBase so noise cannot negate expected forward progress.
    const maxAbsJitter = Math.min(0.02, Math.max(scaledBase * 0.5, Number.EPSILON));
    const randomAdjustment = (Math.random() - 0.5) * 2 * maxAbsJitter;
    let progressDelta = scaledBase + randomAdjustment;
    progressDelta = clampNegativeDeltaWhenLockedAt100(milestone, macro, progressDelta, gameDate);
    if (progressDelta > MAX_DAILY_GLOBAL_MILESTONE_PROGRESS) {
        progressDelta = MAX_DAILY_GLOBAL_MILESTONE_PROGRESS;
    }
    return progressDelta;
}

/**
 * Expected mean global %/day toward this milestone (no RNG). For UI pacing hints only; actual
 * progress uses jitter in `computeMilestoneProgressDelta`.
 */
export function computeExpectedDailyGlobalProgressPercent(
    milestone: TechMilestone,
    macro: MacroState,
    gameDate: Date,
    simulationDayIndex: number = Number.POSITIVE_INFINITY,
    parallelFrontierDampFactor: number = 1
): number {
    if (milestone.difficulty <= 0) return 0;
    const earliestSim = effectiveGlobalProgressEarliestSimulationDay(milestone, macro);
    if (simulationDayIndex < earliestSim) {
        return 0;
    }
    if (milestone.globalProgress >= 100) {
        const minEff = effectiveMinDaysAfterPrereq(milestone, macro);
        if (minEff > 0) {
            const d = daysSinceLatestPrereq(milestone, macro, gameDate);
            if (d === null || d < minEff) return 0;
        }
    }
    const impulse = computeGlobalTechImpulseForCategory(macro, milestone.category);
    const rawDaily =
        (impulse / globalProgressDifficultyDivisor(milestone.difficulty)) *
        combinedTechProgressEventFactor(macro) *
        parallelFrontierDampFactor;
    const rawMult = macro.techProgressMultiplier?.[milestone.category] ?? 1.0;
    const categoryMultiplier = Math.max(
        MIN_POLICY_TECH_MULTIPLIER,
        Math.min(MAX_DAILY_CATEGORY_TECH_MULTIPLIER, Number.isFinite(rawMult) ? rawMult : 1.0)
    );
    let scaledBase =
        rawDaily * categoryMultiplier * earthboundSpacePolicyProgressMultiplier(macro, milestone);
    scaledBase = clampNegativeDeltaWhenLockedAt100(milestone, macro, scaledBase, gameDate);
    return Math.min(MAX_DAILY_GLOBAL_MILESTONE_PROGRESS, Math.max(0, scaledBase));
}

/** In-game days to reach 100% global progress at expected daily pace, or null if not advancing. */
export function estimateInGameDaysToGlobal100Percent(
    milestone: TechMilestone,
    macro: MacroState,
    gameDate: Date,
    simulationDayIndex: number = Number.POSITIVE_INFINITY,
    parallelFrontierDampFactor: number = 1
): number | null {
    const p = milestone.globalProgress;
    if (p >= 100) return 0;
    const daily = computeExpectedDailyGlobalProgressPercent(
        milestone,
        macro,
        gameDate,
        simulationDayIndex,
        parallelFrontierDampFactor
    );
    if (daily <= 0) return null;
    return (100 - p) / daily;
}
