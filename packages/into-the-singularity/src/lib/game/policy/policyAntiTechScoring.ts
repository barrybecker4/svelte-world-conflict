import type { PolicyEffectDescriptor } from '../types/policy';

export const TECH_PROGRESS_MULTIPLIER_PREFIX = 'techProgressMultiplier_';

/**
 * Default weights for inferring anti-tech drag from macro effects (before per-decision cap/scale).
 * Tune here instead of scattering literals in `policyEffects`.
 */
export const POLICY_ANTI_TECH_WEIGHTS = {
    techProgressNegativeDelta: 1.8,
    techProgressShortfallAbsolute: 1.8,
    aiProductivityNegativeDelta: 2.4,
    /** Applied to raw `macro_delta` value; runtime scales fear by ×100 elsewhere. */
    fearIndexPositiveDeltaPerUnit: 0.03,
    politicalStabilityNegativeDelta: 1.2,
    energyCostIncreaseDelta: 1.5,
    energyCostAbsoluteAboveOne: 1.5
} as const;

/**
 * Inferred anti-tech score for one effect when neither `antiTechDrag` nor `antiTechWeight` overrides apply.
 */
export function defaultAntiTechDeltaForEffect(effect: PolicyEffectDescriptor): number {
    const { macroField, type, value } = effect;
    const W = POLICY_ANTI_TECH_WEIGHTS;

    if (macroField.startsWith(TECH_PROGRESS_MULTIPLIER_PREFIX)) {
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
