import type { EventEffect, EventEffectType, MacroState } from '../types';
import {
    applyAssetPriceChange,
    applyGoldBaselineToCurrent,
    applyStockChange
} from './effectHandlers/assetPriceHandlers';
export {
    applyAssetPriceChange,
    applyGoldBaselineToCurrent,
    applyStockChange
} from './effectHandlers/assetPriceHandlers';
import {
    applyAIAdoptionChange,
    applyBitcoinAdoptionChange,
    applyBitcoinPriceChange,
    applyDebtToGdpChange,
    applyEnergyCostChange,
    applyFearIndexChange,
    applyFiatConfidenceChange,
    applyGDPChange,
    applyIndustryTAMCollapse,
    applyIndustryTAMMultiply,
    applyInflationChange,
    applyLifeExpectancyChange,
    applyMarketSentimentChange,
    applyPoliticalStabilityChange,
    applyPopulationChange,
    applyRegulatoryChange,
    applyUnemploymentChange
} from './effectHandlers/macroEffectHandlers';
export {
    applyAIAdoptionChange,
    applyBitcoinAdoptionChange,
    applyBitcoinPriceChange,
    applyDebtToGdpChange,
    applyEnergyCostChange,
    applyFearIndexChange,
    applyFiatConfidenceChange,
    applyGDPChange,
    applyIndustryTAMCollapse,
    applyIndustryTAMMultiply,
    applyInflationChange,
    applyLifeExpectancyChange,
    applyMarketSentimentChange,
    applyPoliticalStabilityChange,
    applyPopulationChange,
    applyRegulatoryChange,
    applyUnemploymentChange
} from './effectHandlers/macroEffectHandlers';
import { applyStructuralRegimeShift, applyTechMilestoneUnlock } from './effectHandlers/structuralRegimeEffectHandlers';
export { applyStructuralRegimeShift, applyTechMilestoneUnlock } from './effectHandlers/structuralRegimeEffectHandlers';

export type ApplyEventEffectContext = { currentDate: Date };

type EffectHandler = (effect: EventEffect, macro: MacroState, context?: ApplyEventEffectContext) => void;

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
    tech_progress_event_factor: () => {
        /* Applied in eventEffects.applyTechProgressEventFactorForEffect with event id */
    },
    life_expectancy_change: applyLifeExpectancyChange,
    tech_milestone_unlock: (effect, macro, context) => {
        const milestoneId = getRequiredTechMilestoneTarget(effect);
        const achievementDate = context?.currentDate ?? new Date();
        applyTechMilestoneUnlock(
            {
                type: 'tech_milestone_unlock',
                target: milestoneId,
                description: effect.description
            },
            macro,
            achievementDate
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

export function applyEventEffect(effect: EventEffect, macro: MacroState, context?: ApplyEventEffectContext): void {
    EFFECT_HANDLERS[effect.type](effect, macro, context);
}
