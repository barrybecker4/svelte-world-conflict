// Apply policy decision effects to macro state

import type { Industry } from '../types/core';
import type { MacroState } from '../types/macro';
import type { PolicyQuestion, PolicyEffectDescriptor } from '../types/policy';
import { INDUSTRIES } from '../constants';
import { getMaxGdpGrowthCap } from '../macro/macroIndicators';

const INDUSTRY_KEYS = Object.keys(INDUSTRIES) as Industry[];

const NUMERIC_MACRO_FIELDS = new Set([
    'gdpGrowthRate',
    'inflationRate',
    'interestRate',
    'unemploymentRate',
    'debtToGdp',
    'marketSentiment',
    'fearIndex',
    'fiatConfidence',
    'bitcoinAdoption',
    'aiProductivityGain',
    'energyCostMultiplier',
    'lifeExpectancy',
    'politicalStability',
    'ubiAmount',
    'globalPopulation',
    'populationGrowthRateMultiplier',
    'yearsElapsed',
]);

const TECH_PROGRESS_PREFIX = 'techProgressMultiplier_';

/**
 * Apply policy decision effects to macro state
 */
export function applyPolicyDecisionEffects(
    macro: MacroState,
    question: PolicyQuestion,
    outcome: 'yes' | 'no'
): void {
    const effects = outcome === 'yes' ? question.effectsYes : question.effectsNo;

    for (const effect of effects) {
        applyEffect(macro, effect);
    }
}

function applyEffect(macro: MacroState, effect: PolicyEffectDescriptor): void {
    const { macroField, type, value } = effect;

    if (macroField === 'regulatoryEnvironment') {
        // Apply to all industries
        for (const industry of INDUSTRY_KEYS) {
            const current = macro.regulatoryEnvironment[industry] ?? 0.5;
            macro.regulatoryEnvironment[industry] = clamp(
                type === 'macro_absolute' ? value : current + value,
                0,
                1
            );
        }
        return;
    }

    if (macroField.startsWith(TECH_PROGRESS_PREFIX)) {
        const category = macroField.slice(TECH_PROGRESS_PREFIX.length);
        const multipliers = macro.techProgressMultiplier ?? {};
        const current = multipliers[category] ?? 1.0;
        const newValue = type === 'macro_absolute' ? value : current + value;
        if (!macro.techProgressMultiplier) {
            macro.techProgressMultiplier = {};
        }
        macro.techProgressMultiplier[category] = Math.max(0.5, Math.min(1.5, newValue));
        return;
    }

    if (NUMERIC_MACRO_FIELDS.has(macroField)) {
        const macroRecord = macro as unknown as Record<string, number>;
        const defaultForField = macroField === 'populationGrowthRateMultiplier' ? 1.0 : 0;
        let current = macroRecord[macroField] ?? defaultForField;
        let effectiveValue = value;
        // fearIndex uses 0-100 scale; policy effects use 0-1 scale deltas (0.05 = 5 points)
        if (macroField === 'fearIndex' && type !== 'macro_absolute') {
            effectiveValue = value * 100;
        }
        const newValue = type === 'macro_absolute' ? effectiveValue : current + effectiveValue;
        macroRecord[macroField] = clampField(macro, macroField, newValue);
    }
}

function clampField(macro: MacroState, field: string, value: number): number {
    // GDP growth rate: dynamic cap (10% -> 100%+ with AI/milestones); floor allows black-swan contractions
    if (field === 'gdpGrowthRate') {
        return clamp(value, -0.05, getMaxGdpGrowthCap(macro));
    }
    // Clamp other rates to reasonable ranges
    if (field === 'inflationRate' || field === 'interestRate') {
        return clamp(value, -0.2, 0.2);
    }
    if (field === 'unemploymentRate') {
        return clamp(value, 0, 1);
    }
    if (field === 'politicalStability' || field === 'marketSentiment') {
        return clamp(value, 0, 1);
    }
    if (field === 'fearIndex') {
        return clamp(value, 0, 100);
    }
    if (field === 'bitcoinAdoption') {
        return clamp(value, 0, 100);
    }
    if (field === 'energyCostMultiplier') {
        return clamp(value, 0.01, 2);
    }
    if (field === 'lifeExpectancy') {
        return clamp(value, 50, 250);
    }
    if (field === 'globalPopulation') {
        return clamp(value, 1e9, 1e12);
    }
    if (field === 'populationGrowthRateMultiplier') {
        return clamp(value, 0.5, 2);
    }
    return value;
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}
