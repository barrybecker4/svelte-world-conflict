import type { MacroState } from '$lib/game/types';
import type { GlobalAIPopulation } from '$lib/game/types/macro';
import { TECH_CATEGORIES } from '$lib/game/techTree/techTreeMilestonesTypes';

const ONE_MILLION = 1_000_000;
const GROWTH_YEARS = 5;

/**
 * AI population grows exponentially off a 2024 baseline — independent of player action. Without
 * policy damping it hands *any* world (including strong anti-tech worlds) a near-capped
 * `aiProductivityGain`, which feeds the macro tech impulse with a ~3× AI factor and swamps every
 * other anti-tech lever. Scale the productivity gain (both raw population-based and milestone
 * structured bonus) by the AI and overall tech policy climate so restrictive AI policy genuinely
 * throttles the AI contribution to tech progress.
 *
 * Exponent and floor chosen so:
 *   - fully anti-AI (ai multiplier 0.25, avg 0.25): policyScale ≈ 0.18 (strong drag)
 *   - neutral world (avg 1.0): policyScale = 1.0 (unchanged)
 *   - fully pro-tech (avg 1.9): policyScale ≈ 1.2 (modest extra boost)
 */
const AI_PRODUCTIVITY_POLICY_EXPONENT = 1.35;
const AI_PRODUCTIVITY_POLICY_MIN_SCALE = 0.18;
const AI_PRODUCTIVITY_POLICY_MAX_SCALE = 1.2;

/**
 * Restrictive AI/tech policy should not just throttle productivity — it should throttle the raw
 * **deployment** of AI too. Without this, an anti-AI world still has a trillion-AI population by
 * mid-century from the exponential baseline curve, which feeds downstream systems (unemployment,
 * GDP, bitcoin returns, tech impulse) even after `aiProductivityGain` itself is capped. Scale the
 * population total by a milder version of the same policy signal used for productivity.
 *
 *   - fully anti-AI (avg mult 0.25): populationScale ≈ 0.35 (deployment materially slowed)
 *   - neutral (1.0): populationScale = 1.0 (unchanged)
 *   - pro-tech (1.9): populationScale ≈ 1.15 (modest boost, clamped)
 */
const AI_POPULATION_POLICY_EXPONENT = 0.9;
const AI_POPULATION_POLICY_MIN_SCALE = 0.35;
const AI_POPULATION_POLICY_MAX_SCALE = 1.15;

function clamp(x: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, x));
}

function weightedTechPolicyClimate(macro: MacroState): { aiMult: number; avgMult: number; weighted: number } {
    const mods = macro.techProgressMultiplier;
    if (!mods) return { aiMult: 1, avgMult: 1, weighted: 1 };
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
    // Weight the AI category more than the global average (AI policy has direct authority over AI
    // productivity) but do not let the global climate disappear entirely — a broadly anti-tech world
    // should still drag AI productivity even if the AI-specific multiplier is unchanged.
    const weighted = 0.65 * aiMult + 0.35 * avgMult;
    return { aiMult, avgMult, weighted };
}

function aiPolicyProductivityScale(macro: MacroState): number {
    const { weighted } = weightedTechPolicyClimate(macro);
    const scaled = Math.pow(weighted, AI_PRODUCTIVITY_POLICY_EXPONENT);
    return clamp(scaled, AI_PRODUCTIVITY_POLICY_MIN_SCALE, AI_PRODUCTIVITY_POLICY_MAX_SCALE);
}

function aiPolicyPopulationScale(macro: MacroState): number {
    const { weighted } = weightedTechPolicyClimate(macro);
    const scaled = Math.pow(weighted, AI_POPULATION_POLICY_EXPONENT);
    return clamp(scaled, AI_POPULATION_POLICY_MIN_SCALE, AI_POPULATION_POLICY_MAX_SCALE);
}

type PopulationTier = keyof GlobalAIPopulation['byTier'];

interface TierWeights {
    assistant: number;
    worker: number;
    manager: number;
    executive: number;
}

function createEmptyPopulation(): GlobalAIPopulation {
    return {
        total: 0,
        byTier: {
            assistant: 0,
            worker: 0,
            manager: 0,
            executive: 0
        }
    };
}

function getGrowthFactor(yearsSince2024: number): number {
    return Math.pow(10, yearsSince2024 / GROWTH_YEARS);
}

function computePopulationTotal(yearsSince2024: number): number {
    return Math.floor(ONE_MILLION * getGrowthFactor(yearsSince2024));
}

function computeTierWeights(yearsSince2024: number, growthFactor: number): TierWeights {
    const workerOffset = Math.max(0, yearsSince2024 - 3);
    const managerOffset = Math.max(0, yearsSince2024 - 11);
    const executiveOffset = Math.max(0, yearsSince2024 - 13);
    return {
        assistant: 800_000 * growthFactor,
        worker: (150_000 * growthFactor * workerOffset) / 10,
        manager: (40_000 * growthFactor * managerOffset) / 10,
        executive: (10_000 * growthFactor * executiveOffset) / 10
    };
}

function assignRemainingPopulation(
    normalized: GlobalAIPopulation['byTier'],
    remaining: number
): GlobalAIPopulation['byTier'] {
    if (remaining <= 0) return normalized;
    return {
        ...normalized,
        assistant: normalized.assistant + remaining
    };
}

function normalizeTierWeights(total: number, weights: TierWeights): GlobalAIPopulation['byTier'] {
    const rawTotal = Object.values(weights).reduce((sum, value) => sum + value, 0);
    if (rawTotal <= 0) return createEmptyPopulation().byTier;

    const normalizedEntries = Object.entries(weights).map(([tier, value]) => {
        const scaled = Math.floor((value / rawTotal) * total);
        return [tier as PopulationTier, scaled] as const;
    });

    const normalized = Object.fromEntries(normalizedEntries) as GlobalAIPopulation['byTier'];
    const assignedTotal = Object.values(normalized).reduce((sum, value) => sum + value, 0);
    return assignRemainingPopulation(normalized, total - assignedTotal);
}

function ensurePopulation(macro: MacroState): GlobalAIPopulation {
    const currentPopulation = macro.globalAIPopulation;
    if (currentPopulation && typeof currentPopulation === 'object') return currentPopulation;

    const emptyPopulation = createEmptyPopulation();
    macro.globalAIPopulation = emptyPopulation;
    return emptyPopulation;
}

function achieved(macro: MacroState): string[] {
    return macro.achievedMilestones ?? [];
}

function getProductivityCap(macro: MacroState): number {
    const m = achieved(macro);
    if (m.includes('asi')) return 5.7;
    if (m.includes('agi')) return 2.2;
    return 1.0;
}

function computeProductivityGain(totalAiPopulation: number, laborForce: number): number {
    if (laborForce <= 0) return 0;
    return (totalAiPopulation / laborForce) * 0.1;
}

/** Cumulative macro productivity bump from structured AI milestones (single source of truth; not stackable with duplicate tech effects). */
export function getMilestoneStructuredAIBonus(macro: MacroState): number {
    const m = achieved(macro);
    let bonus = 0;
    if (m.includes('proto_agi')) bonus += 0.1;
    if (m.includes('agi')) bonus += 0.15;
    if (m.includes('asi')) bonus += 0.25;
    return bonus;
}

/** Multiplier on effective AI workforce share when major AI milestones unlock (visible kink on world charts). */
export function getMilestoneAIWorkforceShareMultiplier(macro: MacroState): number {
    const m = achieved(macro);
    let mult = 1;
    if (m.includes('proto_agi')) mult += 0.08;
    if (m.includes('agi')) mult += 0.12;
    if (m.includes('asi')) mult += 0.18;
    return mult;
}

export function updateAiProductivityGain(macro: MacroState): void {
    const population = ensurePopulation(macro);
    const rawProductivityGain = computeProductivityGain(population.total, macro.laborForce);
    const bonus = getMilestoneStructuredAIBonus(macro);
    const policyScale = aiPolicyProductivityScale(macro);
    macro.aiProductivityGain = Math.min(
        getProductivityCap(macro),
        (rawProductivityGain + bonus) * policyScale
    );
}

export function updateGlobalAIPopulation(macro: MacroState, gameYear: number): void {
    const yearsSince2024 = gameYear - 2024;
    const rawTotal = computePopulationTotal(yearsSince2024);
    const growthFactor = getGrowthFactor(yearsSince2024);
    const populationScale = aiPolicyPopulationScale(macro);
    // Apply policy scale to the deployed population itself, not just productivity, so downstream
    // systems (GDP, unemployment, bitcoin returns) also reflect restrictive AI deployment.
    const scaledTotal = Math.floor(rawTotal * populationScale);
    const tierWeights = computeTierWeights(yearsSince2024, growthFactor);
    const population = ensurePopulation(macro);

    population.total = scaledTotal;
    population.byTier = normalizeTierWeights(scaledTotal, tierWeights);
    updateAiProductivityGain(macro);
}
