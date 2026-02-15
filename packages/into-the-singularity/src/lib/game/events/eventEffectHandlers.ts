// Event effect handler functions

import type { MacroState, EventEffect, Industry } from '../types';
import type { GlobalAIPopulation } from '../types/macro';
import type { TradableAsset } from '../types/events';
import { TECH_MILESTONES } from '../techTree/techTreeMilestones';

const ASSET_PRICE_KEYS: Record<TradableAsset, keyof MacroState['assetPrices']> = {
    stock_index: 'stockIndex',
    bond_index: 'bondIndex',
    gold: 'gold',
    bitcoin: 'bitcoin',
    real_estate: 'realEstate',
};

/**
 * Apply stock change effect
 */
export function applyStockChange(effect: EventEffect, macro: MacroState): void {
    if (effect.target === 'bond_index') {
        macro.assetPrices.bondIndex *= effect.factor || 1.0;
    } else {
        macro.assetPrices.stockIndex *= effect.factor || 1.0;
    }
}

/**
 * Apply asset price change effect for any tradable asset (gold, bitcoin, etc.)
 */
export function applyAssetPriceChange(effect: EventEffect, macro: MacroState): void {
    const target = effect.target as TradableAsset | undefined;
    if (!target || !(target in ASSET_PRICE_KEYS)) return;
    const priceKey = ASSET_PRICE_KEYS[target];
    const current = macro.assetPrices[priceKey];
    if (typeof current === 'number') {
        macro.assetPrices[priceKey] = current * (effect.factor || 1.0);
    }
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

/**
 * Apply fiat confidence change effect
 */
export function applyFiatConfidenceChange(effect: EventEffect, macro: MacroState): void {
    macro.fiatConfidence = Math.max(0, Math.min(100, macro.fiatConfidence + (effect.absolute || 0)));
}

/**
 * Apply Bitcoin price change effect
 */
export function applyBitcoinPriceChange(effect: EventEffect, macro: MacroState): void {
    macro.assetPrices.bitcoin *= effect.factor || 1.0;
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
        macro.regulatoryEnvironment[industry] = Math.max(0, Math.min(1,
            macro.regulatoryEnvironment[industry] + (effect.absolute || 0)
        ));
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
 */
export function applyStructuralRegimeShift(
    effect: EventEffect,
    macro: MacroState,
    eventId: string
): void {
    const payload = effect.structuralRegimeShift;
    if (!payload) return;
    const shifts = macro.structuralRegimeShifts ?? {};
    macro.structuralRegimeShifts = shifts;
    shifts[eventId] = {
        decayRate: payload.decayRate,
        remainingYears: payload.durationYears,
        durationYears: payload.durationYears,
        assetMultipliers: { ...payload.assetMultipliers },
    };
}

/**
 * Apply tech milestone unlock effect
 * Unlocks a tech milestone if prerequisites are met
 */
export function applyTechMilestoneUnlock(effect: EventEffect, macro: MacroState): void {
    if (!effect.target) return;
    
    const milestoneId = effect.target;
    const milestone = TECH_MILESTONES.find(m => m.id === milestoneId);
    
    if (!milestone) return;
    
    // Check if already unlocked
    if (macro.achievedMilestones.includes(milestoneId)) return;
    
    // Check prerequisites
    const prereqsMet = milestone.prerequisites.every(
        p => macro.achievedMilestones.includes(p)
    );
    
    if (prereqsMet) {
        macro.achievedMilestones.push(milestoneId);
    }
}

/**
 * Apply an event effect to the macro state
 */
export function applyEventEffect(effect: EventEffect, macro: MacroState): void {
    switch (effect.type) {
        case 'stock_change':
            applyStockChange(effect, macro);
            break;
        case 'gdp_change':
            applyGDPChange(effect, macro);
            break;
        case 'unemployment_change':
            applyUnemploymentChange(effect, macro);
            break;
        case 'inflation_change':
            applyInflationChange(effect, macro);
            break;
        case 'fiat_confidence_change':
            applyFiatConfidenceChange(effect, macro);
            break;
        case 'bitcoin_price_change':
            applyBitcoinPriceChange(effect, macro);
            break;
        case 'bitcoin_adoption_change':
            applyBitcoinAdoptionChange(effect, macro);
            break;
        case 'market_sentiment_change':
            applyMarketSentimentChange(effect, macro);
            break;
        case 'fear_index_change':
            applyFearIndexChange(effect, macro);
            break;
        case 'industry_tam_multiply':
            applyIndustryTAMMultiply(effect, macro);
            break;
        case 'industry_tam_collapse':
            applyIndustryTAMCollapse(effect, macro);
            break;
        case 'political_stability_change':
            applyPoliticalStabilityChange(effect, macro);
            break;
        case 'regulatory_change':
            applyRegulatoryChange(effect, macro);
            break;
        case 'ai_adoption_change':
            applyAIAdoptionChange(effect, macro);
            break;
        case 'energy_cost_change':
            applyEnergyCostChange(effect, macro);
            break;
        case 'population_change':
            applyPopulationChange(effect, macro);
            break;
        case 'tech_milestone_unlock':
            applyTechMilestoneUnlock(effect, macro);
            break;
        case 'structural_regime_shift':
            if (effect.target) {
                applyStructuralRegimeShift(effect, macro, effect.target);
            }
            break;
        case 'asset_price_change':
            applyAssetPriceChange(effect, macro);
            break;
    }
}
