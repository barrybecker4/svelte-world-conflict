import type {
    AssetPriceChangeEffect,
    EventEffect,
    EventEffectType,
    Industry,
    MacroState,
    StockChangeEffect,
    StructuralRegimeShiftEffect,
    TechMilestoneUnlockEffect,
    TradableAsset
} from '../types';
import type { GlobalAIPopulation } from '../types/macro';
import { BITCOIN_ADOPTION_FLOOR } from '../constants/gameConstants';
import { TECH_MILESTONES } from '../techTree/techTreeMilestones';

type EffectHandler = (effect: EventEffect, macro: MacroState) => void;

const ASSET_PRICE_KEYS: Record<TradableAsset, keyof MacroState['assetPrices']> = {
    stock_index: 'stockIndex',
    bond_index: 'bondIndex',
    gold: 'gold',
    bitcoin: 'bitcoin',
    real_estate: 'realEstate'
};

function clamp(value: number, minimum: number, maximum: number): number {
    return Math.max(minimum, Math.min(maximum, value));
}

function getSafeAssetPrice(value: number | undefined): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
    return value;
}

function getRequiredTechMilestoneTarget(effect: EventEffect): string {
    const target = 'target' in effect ? effect.target : undefined;
    if (!target) {
        throw new Error('tech_milestone_unlock requires a target milestone id');
    }
    return target;
}

function getRequiredStructuralShiftTarget(effect: EventEffect): string {
    const target = 'target' in effect ? effect.target : undefined;
    if (!target) {
        throw new Error('structural_regime_shift requires a target event id');
    }
    return target;
}

function getRequiredStructuralShiftPayload(effect: EventEffect) {
    const payload = 'structuralRegimeShift' in effect ? effect.structuralRegimeShift : undefined;
    if (!payload) {
        throw new Error('structural_regime_shift requires a structuralRegimeShift payload');
    }
    return payload;
}

export function applyStockChange(effect: StockChangeEffect, macro: MacroState): void {
    if (effect.target === 'bond_index') {
        macro.assetPrices.bondIndex *= effect.factor;
        return;
    }
    macro.assetPrices.stockIndex *= effect.factor;
}

export function applyAssetPriceChange(effect: AssetPriceChangeEffect, macro: MacroState): void {
    const target = effect.target;
    const validTargets = Object.keys(ASSET_PRICE_KEYS);
    const validTargetsList = validTargets.join(', ');
    if (!target || !(target in ASSET_PRICE_KEYS)) {
        throw new Error(
            `asset_price_change requires a valid target (one of ${validTargetsList}), got: ${String(target)}`
        );
    }
    const priceKey = ASSET_PRICE_KEYS[target];
    const current = macro.assetPrices[priceKey];
    const next = getSafeAssetPrice(current) * effect.factor;
    macro.assetPrices[priceKey] = Number.isFinite(next) ? Math.max(0, next) : getSafeAssetPrice(current);
}

export function applyGoldBaselineToCurrent(_effect: EventEffect, macro: MacroState): void {
    const currentGoldPrice = Math.max(0, getSafeAssetPrice(macro.assetPrices.gold));
    macro.initialGoldPrice = currentGoldPrice;
    if (macro.monetaryStandard !== 'bitcoin') return;
    const transitionGoldPrice = macro.assetPricesAtBtcTransition?.gold;
    if (transitionGoldPrice == null || transitionGoldPrice <= 0) return;
    // Keep post-transition floor compatible with transmutation shocks.
    macro.assetPricesAtBtcTransition!.gold = Math.min(transitionGoldPrice, currentGoldPrice);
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

const DEBT_TO_GDP_MIN = 0.3;
const DEBT_TO_GDP_MAX = 3.0;

export function applyDebtToGdpChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'debt_to_gdp_change') return;
    macro.debtToGdp = clamp(macro.debtToGdp + effect.absolute, DEBT_TO_GDP_MIN, DEBT_TO_GDP_MAX);
}

export function applyFiatConfidenceChange(effect: EventEffect, macro: MacroState): void {
    if (effect.type !== 'fiat_confidence_change') return;
    macro.fiatConfidence = clamp(macro.fiatConfidence + effect.absolute, 0, 100);
}

const MIN_BITCOIN_PRICE = 0.01;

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

function scaleGlobalAiPopulationByTier(
    populationByTier: GlobalAIPopulation['byTier'],
    growthFactor: number
): void {
    populationByTier.assistant *= growthFactor;
    populationByTier.worker *= growthFactor;
    populationByTier.manager *= growthFactor;
    populationByTier.executive *= growthFactor;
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
    macro.globalPopulation = Math.max(0, macro.globalPopulation * changeFactor);
    macro.laborForce = Math.max(0, macro.laborForce * changeFactor);
}

export function applyStructuralRegimeShift(
    effect: StructuralRegimeShiftEffect,
    macro: MacroState,
    eventId: string
): void {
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

export function applyTechMilestoneUnlock(effect: TechMilestoneUnlockEffect, macro: MacroState): void {
    const milestoneId = effect.target;
    const milestone = TECH_MILESTONES.find(m => m.id === milestoneId);
    if (!milestone) {
        throw new Error(`tech_milestone_unlock: unknown milestone id "${milestoneId}"`);
    }
    if (macro.achievedMilestones.includes(milestoneId)) return;
    const prerequisitesMet = milestone.prerequisites.every((prerequisite) => macro.achievedMilestones.includes(prerequisite));
    if (!prerequisitesMet) return;
    macro.achievedMilestones.push(milestoneId);
}

const EFFECT_HANDLERS: Record<EventEffectType, EffectHandler> = {
    stock_change: (effect, macro) => {
        if (effect.type !== 'stock_change') return;
        applyStockChange(effect, macro);
    },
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
    tech_milestone_unlock: (effect, macro) => {
        const milestoneId = getRequiredTechMilestoneTarget(effect);
        applyTechMilestoneUnlock(
            {
                type: 'tech_milestone_unlock',
                target: milestoneId,
                description: effect.description
            },
            macro
        );
    },
    structural_regime_shift: (effect, macro) => {
        const eventId = getRequiredStructuralShiftTarget(effect);
        const payload = getRequiredStructuralShiftPayload(effect);
        applyStructuralRegimeShift(
            {
                type: 'structural_regime_shift',
                target: eventId,
                description: effect.description,
                structuralRegimeShift: payload
            },
            macro,
            eventId
        );
    },
    asset_price_change: (effect, macro) => {
        if (effect.type !== 'asset_price_change') {
            const target = 'target' in effect ? effect.target : undefined;
            throw new Error(`asset_price_change requires a valid target (got ${String(target)})`);
        }
        applyAssetPriceChange(effect, macro);
    },
    gold_baseline_to_current: applyGoldBaselineToCurrent
};

export function applyEventEffect(effect: EventEffect, macro: MacroState): void {
    EFFECT_HANDLERS[effect.type](effect, macro);
}
