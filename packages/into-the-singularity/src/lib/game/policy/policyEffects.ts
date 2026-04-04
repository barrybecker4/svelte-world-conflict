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
    'yearsElapsed'
]);

const TECH_PROGRESS_PREFIX = 'techProgressMultiplier_';

type FieldBounds = { min: number; max: number } | ((macro: MacroState) => { min: number; max: number });

const NUMERIC_FIELD_BOUNDS: Record<string, FieldBounds> = {
    gdpGrowthRate: (macro: MacroState) => ({ min: -0.05, max: getMaxGdpGrowthCap(macro) }),
    inflationRate: { min: -0.2, max: 0.3 },
    interestRate: { min: -0.2, max: 0.3 },
    unemploymentRate: { min: 0, max: 1 },
    debtToGdp: { min: 0, max: 10 },
    marketSentiment: { min: 0, max: 1 },
    fearIndex: { min: 0, max: 100 },
    fiatConfidence: { min: 0, max: 1 },
    bitcoinAdoption: { min: 0, max: 100 },
    aiProductivityGain: { min: 0, max: 2.5 },
    energyCostMultiplier: { min: 0.01, max: 2 },
    lifeExpectancy: { min: 50, max: 950 },
    politicalStability: { min: 0, max: 1 },
    ubiAmount: { min: 0, max: 1e7 },
    globalPopulation: { min: 1e9, max: 1e12 },
    populationGrowthRateMultiplier: { min: 0.5, max: 2 },
    yearsElapsed: { min: 0, max: 1e4 }
};

/**
 * Apply policy decision effects to macro state
 */
export function applyPolicyDecisionEffects(macro: MacroState, question: PolicyQuestion, outcome: 'yes' | 'no'): void {
    if (question.id === 'corporate_highly_progressive_tax') {
        macro.corporateTaxPolicy = outcome === 'yes' ? 'progressive' : 'flat';
    }

    const effects = outcome === 'yes' ? question.effectsYes : question.effectsNo;

    for (const effect of effects) {
        applyEffect(macro, effect);
    }

    const industryTamEffects = outcome === 'yes' ? question.industryTamEffectsYes : question.industryTamEffectsNo;
    applyIndustryTamEffects(macro, industryTamEffects);
}

function applyIndustryTamEffects(macro: MacroState, industryTamEffects: PolicyQuestion['industryTamEffectsYes']): void {
    if (!industryTamEffects?.length) return;
    const mods = macro.industryTAMModifiers ?? {};
    macro.industryTAMModifiers = mods;
    for (const { target, factor } of industryTamEffects) {
        mods[target] = (mods[target] ?? 1.0) * factor;
    }
}

function applyRegulatoryEffect(macro: MacroState, effect: PolicyEffectDescriptor): void {
    const { type, value } = effect;
    for (const industry of INDUSTRY_KEYS) {
        const current = macro.regulatoryEnvironment[industry] ?? 0.5;
        const raw = type === 'macro_absolute' ? value : current + value;
        macro.regulatoryEnvironment[industry] = clamp(raw, 0, 1);
    }
}

function applyTechProgressEffect(macro: MacroState, effect: PolicyEffectDescriptor): void {
    const { macroField, type, value } = effect;
    const category = macroField.slice(TECH_PROGRESS_PREFIX.length);
    const existing = macro.techProgressMultiplier ?? {};
    const current = existing[category] ?? 1.0;
    const newValue = type === 'macro_absolute' ? value : current + value;
    const clamped = Math.max(0.5, Math.min(1.5, newValue));
    const mods = macro.techProgressMultiplier ?? (macro.techProgressMultiplier = {});
    mods[category] = clamped;
}

function applyNumericMacroEffect(macro: MacroState, effect: PolicyEffectDescriptor): void {
    const { macroField, type, value } = effect;
    const macroRecord = macro as unknown as Record<string, number>;
    const defaultForField = macroField === 'populationGrowthRateMultiplier' ? 1.0 : 0;
    const current = macroRecord[macroField] ?? defaultForField;
    const effectiveValue = macroField === 'fearIndex' && type !== 'macro_absolute' ? value * 100 : value;
    const newValue = type === 'macro_absolute' ? effectiveValue : current + effectiveValue;
    macroRecord[macroField] = clampField(macro, macroField, newValue);
}

function applyEffect(macro: MacroState, effect: PolicyEffectDescriptor): void {
    const { macroField } = effect;

    if (macroField === 'regulatoryEnvironment') {
        applyRegulatoryEffect(macro, effect);
        return;
    }

    if (macroField.startsWith(TECH_PROGRESS_PREFIX)) {
        applyTechProgressEffect(macro, effect);
        return;
    }

    if (NUMERIC_MACRO_FIELDS.has(macroField)) {
        applyNumericMacroEffect(macro, effect);
        return;
    }

    throw new Error(`Unknown policy effect macroField: ${macroField}`);
}

function clampField(macro: MacroState, field: string, value: number): number {
    const bounds = NUMERIC_FIELD_BOUNDS[field];
    if (!bounds) {
        throw new Error(`No bounds defined for macro field: ${field}`);
    }
    const { min, max } = typeof bounds === 'function' ? bounds(macro) : bounds;
    return clamp(value, min, max);
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}
