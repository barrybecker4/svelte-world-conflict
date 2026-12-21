import type { MacroState } from '../types';
import { getResolvedPolicyOutcome } from '../policy/policyOutcomeLedger';
import { MIN_POLICY_TECH_MULTIPLIER } from '../policy/policyEffects';
import { TECH_CATEGORIES, type TechCategory } from './techTreeMilestonesTypes';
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
const MAX_DAILY_GLOBAL_MILESTONE_PROGRESS = 0.175;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MIN_MAJOR_UNLOCK_COOLDOWN_DAYS = 12;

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
 */
const DAILY_PROGRESS_BASE_SCALE = 145;
/**
 * Final multiplier on **global milestone** tech impulse only (`computeMacroTechImpulseCore`).
 * Momentum + AI population + GDP terms stack multiplicatively on top of `DAILY_PROGRESS_BASE_SCALE`, so
 * lowering the base scalar alone barely moves the singularity calendar; this knob slows the whole tree
 * without touching company R&D or macro chart formulas elsewhere.
 * Primary “whole tree” slowdown vs implicit 1.0 (pairs with `DAILY_PROGRESS_BASE_SCALE` and
 * `treeDepthImpulseEnvelope`).
 */
export const GLOBAL_MILESTONE_PROGRESS_IMPULSE_SCALE = 1.35;
const TECH_POLICY_CLIMATE_IMPULSE_EXPONENT = 0.9;
const MIN_TECH_POLICY_CLIMATE_IMPULSE_FACTOR = 0.27;
const MAX_TECH_POLICY_CLIMATE_IMPULSE_FACTOR = 1.58;
/**
 * Floor was 0.72 — too generous: even at the lowest per-category multiplier (`MIN_POLICY_TECH_MULTIPLIER = 0.25`)
 * the climate factor couldn’t drop below 0.72, so a player voting anti-tech on every question barely slowed
 * the macro impulse. Drop the floor so persistent anti-tech policy actually bites (without bricking progress).
 * Kept deliberately low so avg multipliers near `MIN_POLICY_TECH_MULTIPLIER` materially shrink shared impulse
 * (otherwise singularity year barely moves between all-pro vs all-anti policy runs).
 */
/**
 * Late-game `cumulativeTechMomentumBonus` otherwise ignored policy, so an anti-tech world still
 * enjoyed the same feedback acceleration as a pro-tech one. Scale the bonus by the policy climate
 * so anti-tech worlds decelerate compounding and pro-tech worlds keep most of it.
 */
const MIN_POLICY_CLIMATE_MOMENTUM_SCALE = 0.33;
const MAX_POLICY_CLIMATE_MOMENTUM_SCALE = 1.32;

/**
 * `clamp01(0.55 + gdpGrowthRate * 14)` hits **0** when growth is about −3.9% or worse. That zeros the
 * entire macro tech impulse (and feels like “tech died”). Keep a small floor so depressions slow
 * research without bricking global progress.
 */
const MIN_GDP_FACTOR_FOR_TECH_IMPULSE = 0.12;

/**
 * Per achieved global milestone: adds to `1 + …` so macro impulse gets **feedback** from how many
 * breakthroughs already happened (distinct from `treeDepthImpulseEnvelope`, which is a multiplicative
 * envelope on the base). Caps the bonus at 1 + this value (e.g. 2.55 → multiplier up to 3.55×).
 */
const MAX_CUMULATIVE_TECH_MOMENTUM_BONUS = 2.55;

function cumulativeTechMomentumBonus(achievedCount: number): number {
    // Skip the first few milestones so "momentum" does not stack on an already-hot opening.
    const shifted = Math.max(0, achievedCount - 2);
    const early = Math.min(shifted, 17) * 0.027;
    const mid = Math.min(Math.max(shifted - 17, 0), 10) * 0.06;
    const late = Math.max(shifted - 28, 0) * 0.068;
    return Math.min(MAX_CUMULATIVE_TECH_MOMENTUM_BONUS, early + mid + late);
}

/**
 * **Single envelope** for how shared global-milestone impulse scales with **tree depth** (`n` =
 * achieved global milestones). Historically this was several multiplied “early / first-wave / late”
 * knobs that all depended on the same `n`; that made tuning feel like layered hacks. The model here is
 * still one-dimensional: spillover and coordination improve as more of the tree is complete, but the
 * curve is deliberately not linear so parallel early work does not dump dozens of unlocks into one
 * season, and late policy paths keep some calendar spread.
 *
 * **Not** the same object as `cumulativeTechMomentumBonus`: that term is additive feedback
 * (`1 + bonus`) modeling acceleration from accumulated breakthroughs; this envelope scales the whole
 * impulse before that bonus.
 */
/** Baseline matches the last balance-passing envelope; tune these (not scattered early/late hacks). */
/** Milestone count where early ramp reaches full strength; higher usually speeds progress by sustaining ramp longer. */
const TREE_DEPTH_ENVELOPE_EARLY_RAMP_FULL = 18;
/** Starting value of early ramp at zero milestones; higher usually speeds very-early progress. */
const TREE_DEPTH_ENVELOPE_EARLY_START = 0.42;
/** Base throttle for parallel unlocking pressure; higher usually speeds progress by allowing more early parallelism. */
const TREE_DEPTH_ENVELOPE_PARALLEL_BASE = 0.55;
/** Per-milestone increase to parallel throttle; higher usually speeds progress as the tree fills. */
const TREE_DEPTH_ENVELOPE_PARALLEL_SLOPE = 0.02;
/** Milestone cutoff where opening throttle no longer applies; higher usually speeds progress by extending opening boost. */
const TREE_DEPTH_ENVELOPE_OPENING_UNTIL = 12;
/** Opening throttle baseline at zero milestones; higher usually speeds very-early progress. */
const TREE_DEPTH_ENVELOPE_OPENING_BASE = 0.72;
/** Per-milestone increase to opening throttle before cutoff; higher usually speeds early/mid opening progress. */
const TREE_DEPTH_ENVELOPE_OPENING_SLOPE = 0.03;
const TREE_DEPTH_ENVELOPE_LATE_START = 28;
const TREE_DEPTH_ENVELOPE_LATE_END = 55;
const TREE_DEPTH_ENVELOPE_LATE_FLOOR = 0.92;

function treeDepthImpulseEnvelope(achievedCount: number): number {
    const n = achievedCount;
    const earlyRamp =
        TREE_DEPTH_ENVELOPE_EARLY_START +
        (1 - TREE_DEPTH_ENVELOPE_EARLY_START) * Math.min(1, n / Math.max(1, TREE_DEPTH_ENVELOPE_EARLY_RAMP_FULL));
    const parallelThrottle = Math.min(1, TREE_DEPTH_ENVELOPE_PARALLEL_BASE + n * TREE_DEPTH_ENVELOPE_PARALLEL_SLOPE);
    const opening =
        n >= TREE_DEPTH_ENVELOPE_OPENING_UNTIL
            ? 1
            : Math.min(1, TREE_DEPTH_ENVELOPE_OPENING_BASE + n * TREE_DEPTH_ENVELOPE_OPENING_SLOPE);
    let lateSpread = 1;
    if (n > TREE_DEPTH_ENVELOPE_LATE_START) {
        const span = Math.max(1, TREE_DEPTH_ENVELOPE_LATE_END - TREE_DEPTH_ENVELOPE_LATE_START);
        const t = Math.min(1, (n - TREE_DEPTH_ENVELOPE_LATE_START) / span);
        lateSpread = 1 + (TREE_DEPTH_ENVELOPE_LATE_FLOOR - 1) * t;
    }
    return earlyRamp * parallelThrottle * opening * lateSpread;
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
    return getResolvedPolicyOutcome(macro, decisionId);
}

export function earthboundSpacePolicyProgressMultiplier(macro: MacroState, milestone: TechMilestone): number {
    if (milestone.category !== 'space') return 1;
    for (const [id, expected] of EARTHBOUND_SPACE_POLICY_OUTCOMES) {
        if (macroPolicyOutcome(macro, id) !== expected) {
            return 1;
        }
    }
    const order = Math.max(0, milestone.displayOrder ?? 0);
    return Math.max(EARTHBOUND_SPACE_PROGRESS_FLOOR, 1 - EARTHBOUND_SPACE_ORDER_SLOW_PER_STEP * order);
}

/**
 * Shared macro factors for global tech (everything except per-category regulatory × TAM stretch).
 */
/**
 * Even after `aiProductivityGain` is damped by policy, the milestone-gated structured bonus (+0.5
 * cumulatively once AGI/ASI unlock) still feeds `aiFactor` and gives anti-AI worlds a second wind
 * via the `aiFactor = 1 + 2.3 * aiProductivityGain` term. Scale that amplification by the AI
 * policy multiplier so restrictive AI policy *also* dampens how much each unit of productivity
 * accelerates other tech, not just the productivity value itself.
 */
const AI_IMPULSE_POLICY_EXPONENT = 0.7;
const AI_IMPULSE_POLICY_MIN_SCALE = 0.35;
const AI_IMPULSE_POLICY_MAX_SCALE = 1.15;

function aiPolicyImpulseScale(macro: MacroState): number {
    const mods = macro.techProgressMultiplier;
    if (!mods) return 1;
    const aiMult = typeof mods.ai === 'number' && Number.isFinite(mods.ai) ? mods.ai : 1;
    let sum = 0;
    let count = 0;
    for (const category of TECH_CATEGORIES) {
        const raw = mods[category];
        if (typeof raw === 'number' && Number.isFinite(raw)) {
            sum += raw;
            count++;
        }
    }
    const avgMult = count > 0 ? sum / count : 1;
    const weighted = 0.6 * aiMult + 0.4 * avgMult;
    return clamp(
        Math.pow(weighted, AI_IMPULSE_POLICY_EXPONENT),
        AI_IMPULSE_POLICY_MIN_SCALE,
        AI_IMPULSE_POLICY_MAX_SCALE
    );
}

function computeMacroTechImpulseCore(macro: MacroState): number {
    const gdp = macro.gdpGrowthRate ?? 0.025;
    const gdpFactor = Math.max(MIN_GDP_FACTOR_FOR_TECH_IMPULSE, clamp01(0.55 + gdp * 12));
    const aiProductivity = Math.max(0, macro.aiProductivityGain ?? 0);
    const aiImpulseScale = aiPolicyImpulseScale(macro);
    /** Slightly compress the AI productivity channel so the 10^/years population curve cannot dominate pacing alone. */
    const aiFactorRaw = 1 + aiProductivity * 2.3 * aiImpulseScale;
    const aiFactor = 1 + (aiFactorRaw - 1) * 0.88;
    const stabilityFactor = 0.52 + 0.38 * clamp01(macro.politicalStability ?? 0.8);
    const fearIdx = macro.fearIndex ?? 20;
    const fearFactor = 0.7 + 0.3 * (1 - clamp01(fearIdx / 100));
    const energyFactor =
        macro.energyCostMultiplier > 0 ? Math.min(1.1, 1.35 / Math.max(0.35, macro.energyCostMultiplier)) : 1;
    const avgMult = averageTechProgressMultiplier(macro);
    const techPolicyClimateFactor = clamp(
        Math.pow(avgMult, TECH_POLICY_CLIMATE_IMPULSE_EXPONENT),
        MIN_TECH_POLICY_CLIMATE_IMPULSE_FACTOR,
        MAX_TECH_POLICY_CLIMATE_IMPULSE_FACTOR
    );
    const climateMomentumScale = clamp(
        Math.pow(avgMult, 0.82),
        MIN_POLICY_CLIMATE_MOMENTUM_SCALE,
        MAX_POLICY_CLIMATE_MOMENTUM_SCALE
    );

    const base =
        DAILY_PROGRESS_BASE_SCALE *
        gdpFactor *
        aiFactor *
        stabilityFactor *
        fearFactor *
        energyFactor *
        techPolicyClimateFactor;
    const n = macro.achievedMilestones?.length ?? 0;
    const cumulativeMomentum = 1 + cumulativeTechMomentumBonus(n) * climateMomentumScale;
    return base * cumulativeMomentum * treeDepthImpulseEnvelope(n) * GLOBAL_MILESTONE_PROGRESS_IMPULSE_SCALE;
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

export function averageTechProgressMultiplier(macro: MacroState): number {
    const mods = macro.techProgressMultiplier ?? {};
    let sum = 0;
    for (const category of TECH_CATEGORIES) {
        const raw = mods[category];
        sum += typeof raw === 'number' && Number.isFinite(raw) ? raw : 1;
    }
    return sum / TECH_CATEGORIES.length;
}

/**
 * Scales the lagging-frontier catch-up bonus (`techTree.ts`) so it is not a policy-neutral bypass when
 * `DAILY_PROGRESS_BASE_SCALE` is tuned down — otherwise anti-tech runs still rush the slowest branch.
 * Maps average category policy multipliers ~[MIN_POLICY_TECH_MULTIPLIER, 1] → [floor, 1]; allows slight >1
 * when boosts push the average above 1.
 */
export function laggingFrontierBonusPolicyScale(macro: MacroState): number {
    const avg = averageTechProgressMultiplier(macro);
    const span = 1 - MIN_POLICY_TECH_MULTIPLIER;
    const linear = span > 0 ? (avg - MIN_POLICY_TECH_MULTIPLIER) / span : 1;
    return clamp(linear, 0.1, 1.12);
}

/**
 * Major global unlock cadence can accelerate when society is both pro-tech and stable.
 * This keeps policy trajectories from collapsing into the same calendar year.
 */
function backlogMonthlyMajorLimit(blockedAt100Count: number): number {
    // Shorter campaigns need higher unlock throughput so critical-path nodes are not starved by side branches.
    if (blockedAt100Count >= 6) return 3;
    if (blockedAt100Count >= 1) return 2;
    return 2;
}

/**
 * Under strong anti-tech policy, backlog pressure is an *artifact* of too-fast underlying progress —
 * unlocking multiple/month anyway would erase the player's stated intent. Gate extra slots on a
 * non-restrictive climate so anti-tech policy keeps the cap at 1/month even when the queue is long.
 */
function monthlyMajorGlobalTechUnlockLimit(macro: MacroState, blockedAt100Count: number): number {
    const avgMult = averageTechProgressMultiplier(macro);
    const fear = macro.fearIndex ?? 20;
    const stability = macro.politicalStability ?? 0.8;
    const gdp = macro.gdpGrowthRate ?? 0.02;
    const fastTrackReady = avgMult >= 1.1 && fear <= 45 && stability >= 0.55 && gdp >= 0.01;
    const baseLimit = backlogMonthlyMajorLimit(blockedAt100Count);
    const policyLimit = fastTrackReady ? (blockedAt100Count >= 4 ? 3 : 2) : 2;
    const raw = Math.max(baseLimit, policyLimit);
    // Hard floor of 1/month whenever the tech climate is restrictive (avgMult < 0.85) — backlog
    // alone should not be able to raise unlock throughput against player policy choice.
    if (avgMult < 0.85) return 1;
    return raw;
}

function backlogMajorUnlockCooldownDays(blockedAt100Count: number): number {
    if (blockedAt100Count >= 6) return 8;
    if (blockedAt100Count >= 3) return 10;
    if (blockedAt100Count >= 1) return 12;
    return 14;
}

/**
 * Anti-tech climates previously could still collapse cooldown to ~18 days via backlog, producing
 * the "2 unlocks/month regardless of policy" bug the player reports. Widen the anti-tech end of
 * `cooldownScale` and multiply the backlog-reduced base by an anti-tech floor so restrictive
 * policy actively reinflates cooldown.
 */
function majorUnlockCooldownDays(macro: MacroState, blockedAt100Count: number): number {
    const baseCooldown = backlogMajorUnlockCooldownDays(blockedAt100Count);
    const avgMult = averageTechProgressMultiplier(macro);
    const fearPenalty = clamp01(((macro.fearIndex ?? 20) - 20) / 80);
    const stabilityPenalty = clamp01((0.75 - (macro.politicalStability ?? 0.8)) / 0.45);
    const recessionPenalty = clamp01((0.015 - (macro.gdpGrowthRate ?? 0.02)) / 0.05);
    const policyPressure = clamp(avgMult - 1, -0.75, 0.6);
    const slowdownPressure = fearPenalty * 0.44 + stabilityPenalty * 0.3 + recessionPenalty * 0.26;
    // Wider upper clamp (1.75 vs 1.45) so strong anti-tech can push cooldown back toward baseline
    // even when backlog would otherwise slash it.
    const cooldownScale = clamp(1 - policyPressure * 0.6 + slowdownPressure * 0.45, 0.72, 1.75);
    const scaled = Math.round(baseCooldown * cooldownScale);
    // Enforce a stricter floor under anti-tech: backlog can accelerate, but only so far.
    const antiTechFloor = avgMult < 0.85 ? 32 : MIN_MAJOR_UNLOCK_COOLDOWN_DAYS;
    return Math.max(antiTechFloor, scaled);
}

export function monthlyMajorGlobalTechUnlockAllows(
    macro: MacroState,
    milestoneId: string,
    gameDate: Date,
    blockedAt100Count: number = 0
): boolean {
    if (!milestoneIdCountsTowardMonthlyMajorGlobalCap(milestoneId)) return true;
    const unlocksThisMonth = countMajorGlobalTechAchievementsInCalendarMonth(macro, gameDate);
    if (unlocksThisMonth >= monthlyMajorGlobalTechUnlockLimit(macro, blockedAt100Count)) return false;

    const cooldownDays = majorUnlockCooldownDays(macro, blockedAt100Count);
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

const MIN_EFFECTIVE_MIN_DAYS_AFTER_PREREQ = 30;

function difficultyBandMinDaysCap(difficulty: number): number {
    if (difficulty <= 16) return 40;
    if (difficulty <= 22) return 55;
    if (difficulty <= 28) return 70;
    if (difficulty <= 34) return 90;
    if (difficulty <= 40) return 110;
    return 130;
}

function stageMinDaysCap(achievedCount: number): number {
    if (achievedCount <= 10) return 110;
    if (achievedCount <= 20) return 90;
    if (achievedCount <= 35) return 70;
    return 55;
}

function blockedAt100MinDaysMultiplier(blockedAt100Count: number): number {
    if (blockedAt100Count >= 7) return 0.55;
    if (blockedAt100Count >= 4) return 0.7;
    if (blockedAt100Count >= 2) return 0.85;
    return 1;
}

/**
 * Long `minDaysAfterPrereq` values (e.g. 365–580) were stacking on top of slow 0→100% grinds on hard
 * milestones, producing multi-year stretches with almost no global unlocks. Scale those waits down as
 * more milestones exist so pacing stays closer to steady.
 */
export function effectiveMinDaysAfterPrereq(
    milestone: TechMilestone,
    macro: MacroState,
    blockedAt100Count: number = 0
): number {
    const raw = milestone.minDaysAfterPrereq;
    if (raw == null || milestone.prerequisites.length === 0) return 0;
    const n = macro.achievedMilestones?.length ?? 0;
    const taper = Math.min(0.28, n * 0.0075);
    const scale = Math.max(0.95, 1 - taper);
    const difficultyCap = difficultyBandMinDaysCap(milestone.difficulty);
    const chapterCap = stageMinDaysCap(n);
    const backlogScale = blockedAt100MinDaysMultiplier(blockedAt100Count);
    let scaled = Math.round(Math.min(raw, difficultyCap, chapterCap) * scale * backlogScale);
    const minEffective = milestone.minEffectiveDaysAfterPrereq ?? MIN_EFFECTIVE_MIN_DAYS_AFTER_PREREQ;
    // Colonization / megastructure waits keep their configured floor even under unlock backlog.
    if (milestone.category === 'space' && milestone.minEffectiveDaysAfterPrereq != null) {
        return Math.max(minEffective, scaled);
    }
    if (blockedAt100Count >= 7) {
        return Math.max(14, scaled);
    }
    return Math.max(minEffective, scaled);
}

export function effectiveGlobalProgressEarliestSimulationDay(milestone: TechMilestone): number {
    const raw = milestone.globalProgressEarliestSimulationDay;
    if (raw == null || !Number.isFinite(raw)) return 0;
    return Math.max(0, Math.floor(raw));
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
    const earliestSim = effectiveGlobalProgressEarliestSimulationDay(milestone);
    if (simulationDayIndex < earliestSim) return 0;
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
    const rawGlobalMult = macro.globalTechProgressPolicyMultiplier ?? 1.0;
    const globalTechMultiplier = Math.max(
        MIN_POLICY_TECH_MULTIPLIER,
        Math.min(MAX_DAILY_CATEGORY_TECH_MULTIPLIER, Number.isFinite(rawGlobalMult) ? rawGlobalMult : 1.0)
    );
    const scaledBase =
        rawDaily *
        categoryMultiplier *
        globalTechMultiplier *
        earthboundSpacePolicyProgressMultiplier(macro, milestone);
    // Keep progress positive, but allow broader stochastic pacing (especially late) so multi-year outcomes
    // do not collapse into the same end date.
    const achievedCount = macro.achievedMilestones?.length ?? 0;
    const jitterRatio = Math.min(0.82, 0.44 + achievedCount * 0.009);
    const randomScale = 1 + (Math.random() - 0.5) * 2 * jitterRatio;
    let progressDelta = scaledBase * Math.max(0.12, randomScale);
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
    const earliestSim = effectiveGlobalProgressEarliestSimulationDay(milestone);
    if (simulationDayIndex < earliestSim) return 0;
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
    const rawGlobalMult = macro.globalTechProgressPolicyMultiplier ?? 1.0;
    const globalTechMultiplier = Math.max(
        MIN_POLICY_TECH_MULTIPLIER,
        Math.min(MAX_DAILY_CATEGORY_TECH_MULTIPLIER, Number.isFinite(rawGlobalMult) ? rawGlobalMult : 1.0)
    );
    let scaledBase =
        rawDaily *
        categoryMultiplier *
        globalTechMultiplier *
        earthboundSpacePolicyProgressMultiplier(macro, milestone);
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
