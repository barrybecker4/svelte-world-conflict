import type { EventEffect, Industry, MacroState } from '../../types';
import type { GlobalAIPopulation } from '../../types/macro';
import { BITCOIN_ADOPTION_FLOOR } from '../../constants/gameConstants';
import { getSafeAssetPrice } from '../assetPriceUtils';

function clamp(value: number, minimum: number, maximum: number): number {
    return Math.max(minimum, Math.min(maximum, value));
}

const DEBT_TO_GDP_MIN = 0.3;
const DEBT_TO_GDP_MAX = 3.0;
const MIN_BITCOIN_PRICE = 0.01;
const LIFE_EXPECTANCY_MIN = 50;
const LIFE_EXPECTANCY_MAX = 950;

function scaleGlobalAiPopulationByTier(populationByTier: GlobalAIPopulation['byTier'], growthFactor: number): void {
    populationByTier.assistant *= growthFactor;
    populationByTier.worker *= growthFactor;
    populationByTier.manager *= growthFactor;
    populationByTier.executive *= growthFactor;
}

export function applyGDPChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'gdp_change') return;
    macro.gdpGrowthRate += effect.absolute;
}

export function applyUnemploymentChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'unemployment_change') return;
    macro.unemploymentRate = clamp(macro.unemploymentRate + effect.absolute, 0, 1);
}

export function applyInflationChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'inflation_change') return;
    macro.inflationRate += effect.absolute;
}

export function applyDebtToGdpChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'debt_to_gdp_change') return;
    macro.debtToGdp = clamp(macro.debtToGdp + effect.absolute, DEBT_TO_GDP_MIN, DEBT_TO_GDP_MAX);
}

export function applyFiatConfidenceChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'fiat_confidence_change') return;
    macro.fiatConfidence = clamp(macro.fiatConfidence + effect.absolute, 0, 100);
}

export function applyBitcoinPriceChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'bitcoin_price_change') return;
    const current = macro.assetPrices?.bitcoin;
    const next = getSafeAssetPrice(current) * effect.factor;
    const value = Number.isFinite(next) ? Math.max(MIN_BITCOIN_PRICE, next) : getSafeAssetPrice(current);
    if (macro.assetPrices) macro.assetPrices.bitcoin = value;
}

export function applyBitcoinAdoptionChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'bitcoin_adoption_change') return;
    macro.bitcoinAdoption = clamp(macro.bitcoinAdoption + effect.absolute, BITCOIN_ADOPTION_FLOOR, 100);
}

export function applyMarketSentimentChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'market_sentiment_change') return;
    const delta = effect.absolute / 100;
    macro.marketSentiment = clamp(macro.marketSentiment + delta, 0, 1);
}

export function applyFearIndexChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'fear_index_change') return;
    macro.fearIndex = clamp(macro.fearIndex + effect.absolute, 0, 100);
}

export function applyIndustryTAMMultiply(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'industry_tam_multiply') return;
    const mods = macro.industryTAMModifiers ?? {};
    macro.industryTAMModifiers = mods;
    mods[effect.target] = (mods[effect.target] ?? 1.0) * effect.factor;
}

export function applyIndustryTAMCollapse(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'industry_tam_collapse') return;
    const mods = macro.industryTAMModifiers ?? {};
    macro.industryTAMModifiers = mods;
    mods[effect.target] = 0.01;
}

export function applyPoliticalStabilityChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'political_stability_change') return;
    macro.politicalStability = clamp(macro.politicalStability + effect.absolute, 0, 100);
}

export function applyRegulatoryChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'regulatory_change') return;
    for (const industry of Object.keys(macro.regulatoryEnvironment) as Industry[]) {
        const nextValue = macro.regulatoryEnvironment[industry] + effect.absolute;
        macro.regulatoryEnvironment[industry] = clamp(nextValue, 0, 1);
    }
}

export function applyAIAdoptionChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'ai_adoption_change') return;
    const globalAiPopulation = macro.globalAIPopulation;
    if (!globalAiPopulation || typeof globalAiPopulation !== 'object') return;
    const growthFactor = 1 + effect.absolute;
    const aiPopulation = globalAiPopulation as GlobalAIPopulation;
    aiPopulation.total *= growthFactor;
    scaleGlobalAiPopulationByTier(aiPopulation.byTier, growthFactor);
}

export function applyEnergyCostChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'energy_cost_change') return;
    macro.energyCostMultiplier *= effect.factor;
}

export function applyPopulationChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'population_change') return;
    const changeFactor = 1 + effect.absolute;
    const biological = Math.max(0, macro.biologicalHumanPopulation ?? macro.globalPopulation ?? 0);
    const digital = Math.max(0, macro.digitalHumanPopulation ?? 0);
    macro.biologicalHumanPopulation = Math.max(0, biological * changeFactor);
    macro.digitalHumanPopulation = digital;
    macro.globalPopulation = macro.biologicalHumanPopulation + macro.digitalHumanPopulation;
    macro.laborForce = Math.max(0, macro.laborForce * changeFactor);
}

export function applyLifeExpectancyChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'life_expectancy_change') return;
    macro.lifeExpectancy = clamp(macro.lifeExpectancy + effect.absolute, LIFE_EXPECTANCY_MIN, LIFE_EXPECTANCY_MAX);
}
