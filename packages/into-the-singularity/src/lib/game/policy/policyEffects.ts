// Apply policy decision effects to macro state

import type { Industry } from '../types/core';
import type { MacroState } from '../types/macro';
import type { PolicyQuestion, PolicyEffectDescriptor } from '../types/policy';
import { INDUSTRIES } from '../constants';
import { getMaxGdpGrowthCap } from '../macro/macroIndicators';
import { TECH_CATEGORIES } from '../techTree/techTreeMilestonesTypes';
import {
    defaultAntiTechDeltaForEffect,
    TECH_PROGRESS_MULTIPLIER_PREFIX
} from './policyAntiTechScoring';

const INDUSTRY_KEYS = Object.keys(INDUSTRIES) as Industry[];

/** Policy effect field: `macro_delta` is multiplicative on spot, `new = max(0.01, price * (1 + value))`. */
export const ASSET_PRICE_BITCOIN_POLICY_FIELD = 'assetPriceBitcoin';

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
    'globalTechProgressPolicyMultiplier'
]);

/** Floor for per-category `techProgressMultiplier` from policy; aligned with daily progress clamp in `techProgress.ts`. */
export const MIN_POLICY_TECH_MULTIPLIER = 0.25;
export const MAX_POLICY_TECH_MULTIPLIER = 2.15;
const MAX_POLICY_ANTI_TECH_DRAG_PER_DECISION = 0.5;
const POLICY_ANTI_TECH_DRAG_SCALE = 0.95;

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
    yearsElapsed: { min: 0, max: 1e4 },
    globalTechProgressPolicyMultiplier: { min: MIN_POLICY_TECH_MULTIPLIER, max: MAX_POLICY_TECH_MULTIPLIER }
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
    applyAntiTechPolicyDrag(macro, effects);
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
    const category = macroField.slice(TECH_PROGRESS_MULTIPLIER_PREFIX.length);
    const existing = macro.techProgressMultiplier ?? {};
    const current = existing[category] ?? 1.0;
    const newValue = type === 'macro_absolute' ? value : current + value;
    const clamped = Math.max(MIN_POLICY_TECH_MULTIPLIER, Math.min(MAX_POLICY_TECH_MULTIPLIER, newValue));
    const mods = macro.techProgressMultiplier ?? (macro.techProgressMultiplier = {});
    mods[category] = clamped;

    // Positive category policy tends to spill into adjacent research ecosystems (talent, tooling, capital).
    // Slightly stronger spillover makes pro-tech votes more globally compounding instead of narrowly local.
    if (type === 'macro_delta' && value > 0) {
        const spill = value * 0.2;
        if (spill > 0) {
            for (const other of TECH_CATEGORIES) {
                if (other === category) continue;
                const prior = mods[other] ?? 1.0;
                mods[other] = Math.max(
                    MIN_POLICY_TECH_MULTIPLIER,
                    Math.min(MAX_POLICY_TECH_MULTIPLIER, prior + spill)
                );
            }
        }
    }
}

function antiTechScoreForEffect(effect: PolicyEffectDescriptor): number {
    if (typeof effect.antiTechDrag === 'number' && Number.isFinite(effect.antiTechDrag)) {
        return Math.max(0, effect.antiTechDrag);
    }
    const base = defaultAntiTechDeltaForEffect(effect);
    if (typeof effect.antiTechWeight === 'number' && Number.isFinite(effect.antiTechWeight)) {
        return Math.max(0, base * effect.antiTechWeight);
    }
    return base;
}

function applyAntiTechPolicyDrag(macro: MacroState, effects: PolicyEffectDescriptor[]): void {
    if (!effects.length) return;
    const score = effects.reduce((sum, effect) => sum + antiTechScoreForEffect(effect), 0);
    if (score <= 0) return;
    const mods = macro.techProgressMultiplier ?? (macro.techProgressMultiplier = {});
    const averageCurrent =
        TECH_CATEGORIES.reduce((sum, category) => sum + (mods[category] ?? 1.0), 0) / TECH_CATEGORIES.length;
    const persistenceBias = Math.max(0, Math.min(0.12, (1 - averageCurrent) * 0.35));
    const drag = Math.min(MAX_POLICY_ANTI_TECH_DRAG_PER_DECISION, score * POLICY_ANTI_TECH_DRAG_SCALE + persistenceBias);
    const factor = Math.max(0.01, 1 - drag);
    for (const category of TECH_CATEGORIES) {
        const current = mods[category] ?? 1.0;
        mods[category] = Math.max(MIN_POLICY_TECH_MULTIPLIER, current * factor);
    }
    // Intentionally do not apply this drag to `globalTechProgressPolicyMultiplier`: daily progress
    // already multiplies category × global, so scaling both would double-count the same stance.
}

function applyAssetPriceBitcoinEffect(macro: MacroState, effect: PolicyEffectDescriptor): void {
    const { type, value } = effect;
    const current = macro.assetPrices?.bitcoin ?? 0;
    if (!Number.isFinite(current) || current <= 0) return;
    if (type === 'macro_absolute') {
        macro.assetPrices.bitcoin = Math.max(0.01, value);
        return;
    }
    if (type === 'macro_delta') {
        macro.assetPrices.bitcoin = Math.max(0.01, current * (1 + value));
    }
}

function applyNumericMacroEffect(macro: MacroState, effect: PolicyEffectDescriptor): void {
    const { macroField, type, value } = effect;
    const macroRecord = macro as unknown as Record<string, number>;
    const defaultForField =
        macroField === 'populationGrowthRateMultiplier' || macroField === 'globalTechProgressPolicyMultiplier'
            ? 1.0
            : 0;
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

    if (macroField.startsWith(TECH_PROGRESS_MULTIPLIER_PREFIX)) {
        applyTechProgressEffect(macro, effect);
        return;
    }

    if (macroField === ASSET_PRICE_BITCOIN_POLICY_FIELD) {
        applyAssetPriceBitcoinEffect(macro, effect);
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
