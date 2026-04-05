import type { MacroState } from '../types';
import type { Industry } from '../types/core';
import { addDays } from '../utils/dateUtils';
import type { TechMilestone } from './techTreeMilestonesTypes';
import { ALLOWED_MACRO_CHANGE_FIELDS, isValidIndustryTarget } from './techTreeMilestoneGraph';

function ensureIndustryTamModifiers(macro: MacroState): Partial<Record<Industry, number>> {
    return macro.industryTAMModifiers ?? (macro.industryTAMModifiers = {});
}

export function applyTamMultiply(macro: MacroState, effect: { target?: string; factor?: number }): void {
    if (!effect.target || !isValidIndustryTarget(effect.target)) return;
    const mods = ensureIndustryTamModifiers(macro);
    const current = mods[effect.target] ?? 1.0;
    mods[effect.target] = current * (effect.factor ?? 1.0);
}

export function applyTamCollapse(macro: MacroState, effect: { target?: string }): void {
    if (!effect.target || !isValidIndustryTarget(effect.target)) return;
    const mods = ensureIndustryTamModifiers(macro);
    mods[effect.target] = 0.01;
}

function clampMacroField(macro: MacroState, field: string, value: number): number {
    if (field === 'marketSentiment') return Math.max(0, Math.min(1, value));
    if (field === 'bitcoinAdoption') return Math.max(0, Math.min(100, value));
    if (field === 'unemploymentRate') return Math.max(0, Math.min(1, value));
    if (field === 'lifeExpectancy') return Math.max(1, Math.min(500, value));
    if (field === 'energyCostMultiplier') return Math.max(0.001, value);
    if (field === 'aiProductivityGain') return Math.max(0, Math.min(10, value));
    return value;
}

export function applyMacroChange(
    macro: MacroState,
    effect: { macroField?: string; macroValue?: number },
    gameDate: Date
): void {
    if (!effect.macroField || effect.macroValue === undefined) return;

    if (effect.macroField === 'singularityReached') {
        macro.singularityEventScheduledFor = addDays(gameDate, 7);
        return;
    }

    if (!ALLOWED_MACRO_CHANGE_FIELDS.has(effect.macroField)) return;

    const record = macro as unknown as Record<string, number>;
    const current = record[effect.macroField] ?? 0;
    const raw = current + effect.macroValue;
    record[effect.macroField] = clampMacroField(macro, effect.macroField, raw);
}

export function applyTechMilestoneEffects(macro: MacroState, milestone: TechMilestone, gameDate: Date): void {
    for (const effect of milestone.effects) {
        if (effect.type === 'tam_multiply') {
            applyTamMultiply(macro, effect);
            continue;
        }
        if (effect.type === 'tam_collapse') {
            applyTamCollapse(macro, effect);
            continue;
        }
        if (effect.type === 'macro_change') {
            applyMacroChange(macro, effect, gameDate);
            continue;
        }
    }
}
