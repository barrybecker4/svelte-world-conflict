import type { Industry } from '../types/core';
import type { MacroState } from '../types';
import type { TechCategory } from './techTreeMilestonesTypes';

/**
 * Per-category weights over industries for regulatory/TAM readouts.
 * Global tech milestone speed does not use these (see `computeGlobalTechImpulseForCategory`).
 */
export const TECH_CATEGORY_INDUSTRY_WEIGHTS: Record<TechCategory, Partial<Record<Industry, number>>> = {
    ai: { ai_ml: 0.55, semiconductors: 0.25, consumer_tech: 0.2 },
    robotics: { robotics: 0.55, semiconductors: 0.25, defense: 0.2 },
    energy: { energy: 0.85, finance: 0.15 },
    materials: { semiconductors: 0.35, energy: 0.35, robotics: 0.3 },
    biotech: { biotech: 0.85, finance: 0.15 },
    neurotech: { biotech: 0.45, consumer_tech: 0.35, ai_ml: 0.2 },
    quantum: { semiconductors: 0.6, ai_ml: 0.25, defense: 0.15 },
    space: { defense: 0.35, energy: 0.35, robotics: 0.3 }
};

function weightedIndustryAverage(
    macro: MacroState,
    weights: Partial<Record<Industry, number>>,
    pick: (ind: Industry) => number
): number {
    let sumW = 0;
    let sum = 0;
    for (const [ind, w] of Object.entries(weights)) {
        if (w == null || w <= 0) continue;
        sum += w * pick(ind as Industry);
        sumW += w;
    }
    if (sumW <= 0) return 1;
    return sum / sumW;
}

/** ~0.75–1.25 from regulatory stance (0–1 favorable). */
export function regulatoryFactorForCategory(macro: MacroState, category: TechCategory): number {
    const weights = TECH_CATEGORY_INDUSTRY_WEIGHTS[category];
    const raw = weightedIndustryAverage(macro, weights, ind => macro.regulatoryEnvironment?.[ind] ?? 0.5);
    return 0.75 + 0.5 * raw;
}

/** TAM pull: defaults to 1 when modifiers missing. */
export function tamFactorForCategory(macro: MacroState, category: TechCategory): number {
    const mods = macro.industryTAMModifiers;
    if (!mods) return 1;
    const weights = TECH_CATEGORY_INDUSTRY_WEIGHTS[category];
    const raw = weightedIndustryAverage(macro, weights, ind => mods[ind] ?? 1);
    return Math.max(0.5, Math.min(1.5, 0.5 + 0.5 * raw));
}
