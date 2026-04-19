import type { Industry } from '../types/core';
import type { PolicyEffectDescriptor, PolicyQuestion } from '../types/policy';
import { INDUSTRIES } from '../constants';
import { TECH_PROGRESS_MULTIPLIER_PREFIX } from './policyAntiTechScoring';
import { ASSET_PRICE_BITCOIN_POLICY_FIELD } from './policyEffects';

const MACRO_FIELD_LABELS: Record<string, string> = {
    gdpGrowthRate: 'GDP growth rate',
    inflationRate: 'Inflation',
    interestRate: 'Interest rate',
    unemploymentRate: 'Unemployment',
    debtToGdp: 'Debt-to-GDP',
    marketSentiment: 'Market sentiment',
    fearIndex: 'Fear index',
    fiatConfidence: 'Fiat confidence',
    bitcoinAdoption: 'Bitcoin adoption',
    [ASSET_PRICE_BITCOIN_POLICY_FIELD]: 'Bitcoin spot price',
    aiProductivityGain: 'AI productivity gain',
    energyCostMultiplier: 'Energy cost',
    lifeExpectancy: 'Life expectancy',
    politicalStability: 'Political stability',
    ubiAmount: 'UBI amount',
    globalPopulation: 'Global population',
    populationGrowthRateMultiplier: 'Population growth multiplier',
    yearsElapsed: 'Years elapsed',
    globalTechProgressPolicyMultiplier: 'Global tech progress (all categories)',
    regulatoryEnvironment: 'Regulatory environment (all industries)'
};

const TECH_CATEGORY_LABELS: Record<string, string> = {
    ai: 'AI tech progress',
    robotics: 'Robotics tech progress',
    energy: 'Energy tech progress',
    materials: 'Materials tech progress',
    biotech: 'Biotech tech progress',
    neurotech: 'Neurotech tech progress',
    quantum: 'Quantum tech progress',
    space: 'Space tech progress'
};

function industryDisplayName(id: Industry): string {
    return INDUSTRIES[id]?.name ?? id;
}

function techProgressLabel(macroField: string): string {
    const cat = macroField.slice(TECH_PROGRESS_MULTIPLIER_PREFIX.length);
    return TECH_CATEGORY_LABELS[cat] ?? `${cat} tech progress`;
}

export function labelForPolicyMacroField(macroField: string): string {
    if (macroField === 'regulatoryEnvironment') {
        return MACRO_FIELD_LABELS.regulatoryEnvironment;
    }
    if (macroField.startsWith(TECH_PROGRESS_MULTIPLIER_PREFIX)) {
        return techProgressLabel(macroField);
    }
    if (macroField === ASSET_PRICE_BITCOIN_POLICY_FIELD) {
        return MACRO_FIELD_LABELS[ASSET_PRICE_BITCOIN_POLICY_FIELD];
    }
    return MACRO_FIELD_LABELS[macroField] ?? macroField;
}

/** Matches runtime `applyNumericMacroEffect`: fearIndex deltas in data are scaled by 100 when applied. */
function effectiveNumericDelta(macroField: string, type: PolicyEffectDescriptor['type'], value: number): number {
    if (macroField === 'fearIndex' && type !== 'macro_absolute') {
        return value * 100;
    }
    return value;
}

function formatPolicyEffectChange(macroField: string, type: PolicyEffectDescriptor['type'], value: number): string {
    if (macroField === ASSET_PRICE_BITCOIN_POLICY_FIELD) {
        if (type === 'macro_absolute') {
            return `set to $${formatPlainNumber(value)}`;
        }
        const pct = value * 100;
        const sign = pct >= 0 ? '+' : '';
        return `≈ ${sign}${pct.toFixed(0)}% on spot USD (multiplicative)`;
    }
    const eff = effectiveNumericDelta(macroField, type, value);
    if (type === 'macro_absolute') {
        return `set to ${formatPlainNumber(eff)}`;
    }
    const sign = eff > 0 ? '+' : '';
    return `Δ ${sign}${formatPlainNumber(eff)}`;
}

function formatPlainNumber(n: number): string {
    if (!Number.isFinite(n)) return String(n);
    const abs = Math.abs(n);
    if (abs >= 1000 || (abs < 0.0001 && abs > 0)) {
        return n.toExponential(2);
    }
    if (abs >= 1) {
        return n.toFixed(abs >= 10 ? 1 : 2);
    }
    return n.toFixed(4).replace(/\.?0+$/, '') || '0';
}

/**
 * One-line mechanical summary for a single policy effect (for UI lists).
 */
export function formatPolicyEffectLine(effect: PolicyEffectDescriptor): string {
    const label = labelForPolicyMacroField(effect.macroField);
    const change = formatPolicyEffectChange(effect.macroField, effect.type, effect.value);
    const desc = effect.description?.trim();
    if (desc) {
        return `${label}: ${change} — ${desc}`;
    }
    return `${label}: ${change}`;
}

function formatTamFactorLine(target: Industry, factor: number): string {
    const name = industryDisplayName(target);
    const pct = Math.round((factor - 1) * 100);
    const dir = pct >= 0 ? '+' : '';
    return `Industry TAM (${name}): ${dir}${pct}% (multiplicative)`;
}

function specialMechanicalNotes(question: PolicyQuestion, branch: 'yes' | 'no'): string[] {
    if (question.id !== 'corporate_highly_progressive_tax') return [];
    if (branch === 'yes') {
        return ['Corporate tax: switches to progressive brackets when this outcome applies.'];
    }
    return ['Corporate tax: stays flat when this outcome applies.'];
}

export interface PolicyBranchPreview {
    effectLines: string[];
    tamLines: string[];
    flavorLines: string[];
    specialLines: string[];
}

/**
 * Structured preview for one vote branch (static data; same for all clients).
 */
export function buildPolicyBranchPreview(question: PolicyQuestion, branch: 'yes' | 'no'): PolicyBranchPreview {
    const effects = branch === 'yes' ? question.effectsYes : question.effectsNo;
    const effectLines = effects.map(formatPolicyEffectLine);

    const tamRaw = branch === 'yes' ? question.industryTamEffectsYes : question.industryTamEffectsNo;
    const tamLines = (tamRaw ?? []).map(t => formatTamFactorLine(t.target, t.factor));

    const flavorLines: string[] = [];
    const benYes = question.industryBenefitYes;
    const benNo = question.industryBenefitNo;
    if (branch === 'yes') {
        if (benYes?.length) {
            flavorLines.push(`Relative tailwinds if Yes: ${benYes.map(industryDisplayName).join(', ')}`);
        }
        if (benNo?.length) {
            flavorLines.push(`Relative headwinds if Yes: ${benNo.map(industryDisplayName).join(', ')}`);
        }
    } else {
        if (benNo?.length) {
            flavorLines.push(`Relative tailwinds if No: ${benNo.map(industryDisplayName).join(', ')}`);
        }
        if (benYes?.length) {
            flavorLines.push(`Relative headwinds if No: ${benYes.map(industryDisplayName).join(', ')}`);
        }
    }

    return {
        effectLines,
        tamLines,
        flavorLines,
        specialLines: specialMechanicalNotes(question, branch)
    };
}
