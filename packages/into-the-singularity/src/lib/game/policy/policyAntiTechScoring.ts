import type { PolicyEffectDescriptor } from '../types/policy';

export const TECH_PROGRESS_MULTIPLIER_PREFIX = 'techProgressMultiplier_';

/** Policy field that scales all tech categories’ milestone progress (see `techProgress.ts`). */
export const GLOBAL_TECH_PROGRESS_POLICY_FIELD = 'globalTechProgressPolicyMultiplier';

function isTechProgressMultiplierLikeField(macroField: string): boolean {
    return macroField === GLOBAL_TECH_PROGRESS_POLICY_FIELD || macroField.startsWith(TECH_PROGRESS_MULTIPLIER_PREFIX);
}

/**
 * Default weights for inferring anti-tech drag from macro effects (before per-decision cap/scale).
 * Tune here instead of scattering literals in `policyEffects`.
 */
export const POLICY_ANTI_TECH_WEIGHTS = {
    techProgressNegativeDelta: 2.7,
    techProgressShortfallAbsolute: 2.46,
    aiProductivityNegativeDelta: 3.47,
    /**
     * Positive GDP / AI productivity deltas feed macro tech impulse (`computeMacroTechImpulseCore`).
     * Used only for **branch comparison** (e.g. balance tests), not for `applyAntiTechPolicyDrag`, so a
     * “pro-tech” package with +GDP does not incorrectly stack global multiplier drag.
     */
    aiProductivityPositiveDelta: 3.4,
    gdpGrowthPositiveDelta: 2.6,
    /** Applied to raw `macro_delta` value; runtime scales fear by ×100 elsewhere. */
    fearIndexPositiveDeltaPerUnit: 0.0426,
    politicalStabilityNegativeDelta: 1.68,
    energyCostIncreaseDelta: 2.35,
    energyCostAbsoluteAboveOne: 2.02
} as const;

/**
 * Weights for **branch comparison** (anti vs pro branch for a single question). These are calibrated
 * to the *marginal impact* of each macro field on `computeMacroTechImpulseCore`:
 *
 *   gdpGrowthRate Δ = +0.01 → gdpFactor changes by ~+0.12 (≈ +15% relative at default GDP)
 *   aiProductivityGain Δ = +0.1 → aiFactor changes by ~+0.23 (≈ +23% relative at default)
 *   techProgressMultiplier Δ = -0.1 → direct daily penalty of 10%
 *   fearIndex Δ = +0.01 (×100 to 1 fear point) → fearFactor changes by ~−0.003
 *   politicalStability Δ = +0.01 → stabilityFactor changes by ~+0.0038
 *   energyCostMultiplier Δ = +0.1 → energyFactor changes by ~−0.12
 *
 * Result: GDP strongly dominates sentiment signals. Previous scoring heavily under-weighted GDP,
 * so the “anti” path often picked a branch with +GDP that mechanically sped the singularity up.
 */
export const POLICY_BRANCH_IMPULSE_WEIGHTS = {
    techProgressDelta: 10,
    techProgressShortfallAbsolute: 10,
    aiProductivityDelta: 23,
    gdpGrowthDelta: 150,
    fearIndexDeltaPerUnit: 0.3,
    politicalStabilityDelta: 4.6,
    energyCostDelta: 12,
    energyCostAbsoluteAboveOne: 12
} as const;

/**
 * Inferred anti-tech score for one effect when neither `antiTechDrag` nor `antiTechWeight` overrides apply.
 */
export function defaultAntiTechDeltaForEffect(effect: PolicyEffectDescriptor): number {
    const { macroField, type, value } = effect;
    const W = POLICY_ANTI_TECH_WEIGHTS;

    if (isTechProgressMultiplierLikeField(macroField)) {
        if (type === 'macro_delta' && value < 0) {
            return Math.abs(value) * W.techProgressNegativeDelta;
        }
        if (type === 'macro_absolute' && value < 1) {
            return (1 - value) * W.techProgressShortfallAbsolute;
        }
        return 0;
    }
    if (macroField === 'aiProductivityGain') {
        if (type === 'macro_delta' && value < 0) {
            return Math.abs(value) * W.aiProductivityNegativeDelta;
        }
        return 0;
    }
    if (macroField === 'fearIndex' && type === 'macro_delta' && value > 0) {
        return value * 100 * W.fearIndexPositiveDeltaPerUnit;
    }
    if (macroField === 'politicalStability' && type === 'macro_delta' && value < 0) {
        return Math.abs(value) * W.politicalStabilityNegativeDelta;
    }
    if (macroField === 'energyCostMultiplier') {
        if (type === 'macro_delta' && value > 0) {
            return value * W.energyCostIncreaseDelta;
        }
        if (type === 'macro_absolute' && value > 1) {
            return (value - 1) * W.energyCostAbsoluteAboveOne;
        }
    }
    return 0;
}

/**
 * Signed score of how this single effect shifts the macro tech impulse.
 * Positive = pro-tech (speeds singularity), negative = anti-tech (slows singularity).
 *
 * Unlike `defaultAntiTechDeltaForEffect` (which only scores restraint signals for drag application),
 * this accounts for **both sides** of every impulse driver so branch comparison reflects real sim
 * behavior — e.g. a branch with +GDP and +fear can still be net pro-tech because GDP dominates.
 */
export function policyBranchMacroImpulseScoreDeltaForEffect(effect: PolicyEffectDescriptor): number {
    const { macroField, type, value } = effect;
    const W = POLICY_BRANCH_IMPULSE_WEIGHTS;

    if (isTechProgressMultiplierLikeField(macroField)) {
        if (type === 'macro_delta') {
            return value * W.techProgressDelta;
        }
        if (type === 'macro_absolute') {
            return (value - 1) * W.techProgressShortfallAbsolute;
        }
        return 0;
    }
    if (macroField === 'aiProductivityGain' && type === 'macro_delta') {
        return value * W.aiProductivityDelta;
    }
    if (macroField === 'gdpGrowthRate' && type === 'macro_delta') {
        return value * W.gdpGrowthDelta;
    }
    if (macroField === 'fearIndex' && type === 'macro_delta') {
        return -value * 100 * W.fearIndexDeltaPerUnit;
    }
    if (macroField === 'politicalStability' && type === 'macro_delta') {
        return value * W.politicalStabilityDelta;
    }
    if (macroField === 'energyCostMultiplier') {
        if (type === 'macro_delta') {
            return -value * W.energyCostDelta;
        }
        if (type === 'macro_absolute') {
            return -(value - 1) * W.energyCostAbsoluteAboveOne;
        }
    }
    return 0;
}

/** Net slowness = anti-tech signals minus pro-tech signals for a single effect. */
export function policyBranchSingularitySlownessScoreDeltaForEffect(effect: PolicyEffectDescriptor): number {
    return -policyBranchMacroImpulseScoreDeltaForEffect(effect);
}
