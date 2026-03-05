// Event effect handler functions

import type { MacroState, EventEffect, Industry } from '../types';
import type { GlobalAIPopulation } from '../types/macro';
import type { TradableAsset, EventEffectType } from '../types/events';
import { TECH_MILESTONES } from '../techTree/techTreeMilestones';

type EffectHandler = (effect: EventEffect, macro: MacroState) => void;

const ASSET_PRICE_KEYS: Record<TradableAsset, keyof MacroState['assetPrices']> = {
    stock_index: 'stockIndex',
    bond_index: 'bondIndex',
    gold: 'gold',
    bitcoin: 'bitcoin',
    real_estate: 'realEstate'
};

/**
 * Apply stock change effect
 */
export function applyStockChange(effect: EventEffect, macro: MacroState): void {
    if (effect.target === 'bond_index') {
        macro.assetPrices.bondIndex *= effect.factor || 1.0;
        return;
    }
    macro.assetPrices.stockIndex *= effect.factor || 1.0;
}

/**
 * Apply asset price change effect for any tradable asset (gold, bitcoin, etc.)
 * Throws if target is missing or not a known tradable asset (fail-fast).
 * Handles undefined/NaN so event-driven moves (e.g. exchange hack -20%) always apply and show on charts.
 */
export function applyAssetPriceChange(effect: EventEffect, macro: MacroState): void {
    const target = effect.target as TradableAsset | undefined;
    const validTargets = Object.keys(ASSET_PRICE_KEYS);
    const validTargetsList = validTargets.join(', ');
    if (!target || !(target in ASSET_PRICE_KEYS)) {
        throw new Error(
            `asset_price_change requires a valid target (one of ${validTargetsList}), got: ${String(target)}`
        );
    }
    const priceKey = ASSET_PRICE_KEYS[target];
    const current = macro.assetPrices[priceKey];
    const num = typeof current === 'number' && Number.isFinite(current) ? current : 0;
    const factor = effect.factor ?? 1.0;
    const next = num * factor;
    macro.assetPrices[priceKey] = Number.isFinite(next) ? Math.max(0, next) : num;
}

/**
 * Set gold mean-reversion baseline to current gold price (e.g. after Gold Transmutation so it does not recover).
 */
export function applyGoldBaselineToCurrent(_effect: EventEffect, macro: MacroState): void {
    const current = macro.assetPrices.gold;
    const value = typeof current === 'number' && Number.isFinite(current) ? Math.max(0, current) : 0;
    macro.initialGoldPrice = value;
}

/**
 * Apply GDP change effect
 */
export function applyGDPChange(effect: EventEffect, macro: MacroState): void {
    macro.gdpGrowthRate += effect.absolute || 0;
}

/**
 * Apply unemployment change effect
 */
export function applyUnemploymentChange(effect: EventEffect, macro: MacroState): void {
    macro.unemploymentRate = Math.max(0, Math.min(1, macro.unemploymentRate + (effect.absolute || 0)));
}

/**
 * Apply inflation change effect
 */
export function applyInflationChange(effect: EventEffect, macro: MacroState): void {
    macro.inflationRate += effect.absolute || 0;
}

const DEBT_TO_GDP_MIN = 0.3;
const DEBT_TO_GDP_MAX = 3.0;

/**
 * Apply debt-to-GDP change effect (absolute = ratio change, e.g. 0.1 = +10 percentage points).
 */
export function applyDebtToGdpChange(effect: EventEffect, macro: MacroState): void {
    macro.debtToGdp = Math.max(
        DEBT_TO_GDP_MIN,
        Math.min(DEBT_TO_GDP_MAX, macro.debtToGdp + (effect.absolute || 0))
    );
}

/**
 * Apply fiat confidence change effect
 */
export function applyFiatConfidenceChange(effect: EventEffect, macro: MacroState): void {
    macro.fiatConfidence = Math.max(0, Math.min(100, macro.fiatConfidence + (effect.absolute || 0)));
}

/** Min Bitcoin price so charts and logic don't break (e.g. after 99% crash). */
const MIN_BITCOIN_PRICE = 0.01;

/**
 * Apply Bitcoin price change effect (e.g. quantum crack 99% drop, exchange hack -20%).
 * Handles undefined/NaN so event-driven moves are always applied and visible on charts.
 */
export function applyBitcoinPriceChange(effect: EventEffect, macro: MacroState): void {
    const current = macro.assetPrices?.bitcoin;
    const num = typeof current === 'number' && Number.isFinite(current) ? current : 0;
    const factor = effect.factor ?? 1.0;
    const next = num * factor;
    const value = Number.isFinite(next) ? Math.max(MIN_BITCOIN_PRICE, next) : num;
    if (macro.assetPrices) macro.assetPrices.bitcoin = value;
}

/**
 * Apply Bitcoin adoption change effect
 * bitcoinAdoption uses 0-100 scale. absolute = percentage points (e.g. 12 means +12%).
 */
export function applyBitcoinAdoptionChange(effect: EventEffect, macro: MacroState): void {
    macro.bitcoinAdoption = Math.max(0, Math.min(100, macro.bitcoinAdoption + (effect.absolute ?? 0)));
}

/**
 * Apply market sentiment change effect.
 * marketSentiment uses 0-1 scale (0.5 = neutral). Event effects use -100 to 100 scale, so we scale by 1/100.
 */
export function applyMarketSentimentChange(effect: EventEffect, macro: MacroState): void {
    const delta = (effect.absolute || 0) / 100;
    macro.marketSentiment = Math.max(0, Math.min(1, macro.marketSentiment + delta));
}

/**
 * Apply fear index change effect
 */
export function applyFearIndexChange(effect: EventEffect, macro: MacroState): void {
    macro.fearIndex = Math.max(0, Math.min(100, macro.fearIndex + (effect.absolute || 0)));
}

/**
 * Apply industry TAM multiply effect
 */
export function applyIndustryTAMMultiply(effect: EventEffect, macro: MacroState): void {
    const mods = macro.industryTAMModifiers ?? {};
    macro.industryTAMModifiers = mods;
    if (effect.target) {
        mods[effect.target] = (mods[effect.target] ?? 1.0) * (effect.factor ?? 1.0);
    }
}

/**
 * Apply industry TAM collapse effect
 */
export function applyIndustryTAMCollapse(effect: EventEffect, macro: MacroState): void {
    const mods = macro.industryTAMModifiers ?? {};
    macro.industryTAMModifiers = mods;
    if (effect.target) {
        mods[effect.target] = 0.01; // Near collapse
    }
}

/**
 * Apply political stability change effect
 */
export function applyPoliticalStabilityChange(effect: EventEffect, macro: MacroState): void {
    macro.politicalStability = Math.max(0, Math.min(100, macro.politicalStability + (effect.absolute || 0)));
}

/**
 * Apply regulatory change effect
 */
export function applyRegulatoryChange(effect: EventEffect, macro: MacroState): void {
    for (const industry of Object.keys(macro.regulatoryEnvironment) as Industry[]) {
        macro.regulatoryEnvironment[industry] = Math.max(
            0,
            Math.min(1, macro.regulatoryEnvironment[industry] + (effect.absolute || 0))
        );
    }
}

/**
 * Apply AI adoption change effect
 */
export function applyAIAdoptionChange(effect: EventEffect, macro: MacroState): void {
    if (macro.globalAIPopulation && typeof macro.globalAIPopulation === 'object') {
        const growthFactor = 1 + (effect.absolute || 0);
        const aiPop = macro.globalAIPopulation as GlobalAIPopulation;
        aiPop.total *= growthFactor;
    }
}

/**
 * Apply energy cost change effect
 */
export function applyEnergyCostChange(effect: EventEffect, macro: MacroState): void {
    macro.energyCostMultiplier *= effect.factor || 1.0;
}

/**
 * Apply population change effect
 * Reduces both global population and labor force proportionally
 */
export function applyPopulationChange(effect: EventEffect, macro: MacroState): void {
    const changeFactor = 1 + (effect.absolute || 0); // e.g., -0.10 means 0.90 factor (10% reduction)
    macro.globalPopulation = Math.max(0, macro.globalPopulation * changeFactor);
    macro.laborForce = Math.max(0, macro.laborForce * changeFactor);
}

/**
 * Apply structural regime shift effect.
 * Adds long-term return modifiers that decay over time. Keyed by eventId.
 * Throws if structuralRegimeShift payload is missing (fail-fast).
 */
export function applyStructuralRegimeShift(effect: EventEffect, macro: MacroState, eventId: string): void {
    const payload = effect.structuralRegimeShift;
    if (!payload) {
        throw new Error(`structural_regime_shift effect for "${eventId}" is missing structuralRegimeShift payload`);
    }
    const shifts = macro.structuralRegimeShifts ?? {};
    macro.structuralRegimeShifts = shifts;
    shifts[eventId] = {
        decayRate: payload.decayRate,
        remainingYears: payload.durationYears,
        durationYears: payload.durationYears,
        assetMultipliers: { ...payload.assetMultipliers }
    };
}

/**
 * Apply tech milestone unlock effect
 * Unlocks a tech milestone if prerequisites are met.
 * Throws if target is not a known milestone id (fail-fast).
 */
export function applyTechMilestoneUnlock(effect: EventEffect, macro: MacroState): void {
    if (!effect.target) return;

    const milestoneId = effect.target;
    const milestone = TECH_MILESTONES.find(m => m.id === milestoneId);

    if (!milestone) {
        throw new Error(`tech_milestone_unlock: unknown milestone id "${milestoneId}"`);
    }

    if (macro.achievedMilestones.includes(milestoneId)) return;

    const prereqsMet = milestone.prerequisites.every(p => macro.achievedMilestones.includes(p));

    if (prereqsMet) {
        macro.achievedMilestones.push(milestoneId);
    }
}

const EFFECT_HANDLERS: Record<EventEffectType, EffectHandler> = {
    stock_change: applyStockChange,
    gdp_change: applyGDPChange,
    unemployment_change: applyUnemploymentChange,
    inflation_change: applyInflationChange,
    debt_to_gdp_change: applyDebtToGdpChange,
    fiat_confidence_change: applyFiatConfidenceChange,
    bitcoin_price_change: applyBitcoinPriceChange,
    bitcoin_adoption_change: applyBitcoinAdoptionChange,
    market_sentiment_change: applyMarketSentimentChange,
    fear_index_change: applyFearIndexChange,
    industry_tam_multiply: applyIndustryTAMMultiply,
    industry_tam_collapse: applyIndustryTAMCollapse,
    political_stability_change: applyPoliticalStabilityChange,
    regulatory_change: applyRegulatoryChange,
    ai_adoption_change: applyAIAdoptionChange,
    energy_cost_change: applyEnergyCostChange,
    population_change: applyPopulationChange,
    tech_milestone_unlock: applyTechMilestoneUnlock,
    structural_regime_shift: (effect, macro) => {
        if (effect.target) applyStructuralRegimeShift(effect, macro, effect.target);
    },
    asset_price_change: applyAssetPriceChange,
    gold_baseline_to_current: applyGoldBaselineToCurrent
};

/**
 * Apply an event effect to the macro state
 */
export function applyEventEffect(effect: EventEffect, macro: MacroState): void {
    EFFECT_HANDLERS[effect.type](effect, macro);
}
