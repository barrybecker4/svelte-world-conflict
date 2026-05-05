import type { Industry, MonetaryStandard } from '../core';

export type EventDuration =
    | { type: 'instant' }
    | { type: 'days'; count: number }
    | { type: 'weeks'; count: number }
    | { type: 'months'; count: number }
    | { type: 'years'; count: number }
    /** Resolved once at activation to a concrete year count in [min, max]. */
    | { type: 'years_random'; min: number; max: number };

export type TradableAsset = 'stock_index' | 'bond_index' | 'gold' | 'bitcoin' | 'real_estate';

export interface StructuralRegimeShiftPayload {
    durationYears: number;
    decayRate: number;
    assetMultipliers: Partial<Record<TradableAsset, number>>;
}

interface BaseEventEffect {
    description: string;
}

export interface StockChangeEffect extends BaseEventEffect {
    type: 'stock_change';
    factor: number;
    target?: 'bond_index';
}

interface AbsoluteEventEffect extends BaseEventEffect {
    absolute: number;
}

interface FactorEventEffect extends BaseEventEffect {
    factor: number;
}

export interface GdpChangeEffect extends AbsoluteEventEffect {
    type: 'gdp_change';
}

export interface UnemploymentChangeEffect extends AbsoluteEventEffect {
    type: 'unemployment_change';
}

export interface InflationChangeEffect extends AbsoluteEventEffect {
    type: 'inflation_change';
}

export interface DebtToGdpChangeEffect extends AbsoluteEventEffect {
    type: 'debt_to_gdp_change';
}

export interface FiatConfidenceChangeEffect extends AbsoluteEventEffect {
    type: 'fiat_confidence_change';
}

export interface BitcoinPriceChangeEffect extends FactorEventEffect {
    type: 'bitcoin_price_change';
}

export interface BitcoinAdoptionChangeEffect extends AbsoluteEventEffect {
    type: 'bitcoin_adoption_change';
}

export interface MarketSentimentChangeEffect extends AbsoluteEventEffect {
    type: 'market_sentiment_change';
}

export interface FearIndexChangeEffect extends AbsoluteEventEffect {
    type: 'fear_index_change';
}

export interface IndustryTamMultiplyEffect extends FactorEventEffect {
    type: 'industry_tam_multiply';
    target: Industry;
}

export interface IndustryTamCollapseEffect extends BaseEventEffect {
    type: 'industry_tam_collapse';
    target: Industry;
}

export interface PoliticalStabilityChangeEffect extends AbsoluteEventEffect {
    type: 'political_stability_change';
}

export interface RegulatoryChangeEffect extends AbsoluteEventEffect {
    type: 'regulatory_change';
}

export interface AiAdoptionChangeEffect extends AbsoluteEventEffect {
    type: 'ai_adoption_change';
}

export interface EnergyCostChangeEffect extends FactorEventEffect {
    type: 'energy_cost_change';
}

export interface PopulationChangeEffect extends AbsoluteEventEffect {
    type: 'population_change';
}

/** Multiplies global tech milestone progress delta while the parent black-swan event is active (see techProgressEventFactors). */
export interface TechProgressEventFactorEffect extends FactorEventEffect {
    type: 'tech_progress_event_factor';
}

export interface LifeExpectancyChangeEffect extends AbsoluteEventEffect {
    type: 'life_expectancy_change';
}

export interface TechMilestoneUnlockEffect extends BaseEventEffect {
    type: 'tech_milestone_unlock';
    target: string;
}

export interface StructuralRegimeShiftEffect extends BaseEventEffect {
    type: 'structural_regime_shift';
    target: string;
    structuralRegimeShift: StructuralRegimeShiftPayload;
}

export interface AssetPriceChangeEffect extends FactorEventEffect {
    type: 'asset_price_change';
    target: TradableAsset;
}

export interface GoldBaselineToCurrentEffect extends BaseEventEffect {
    type: 'gold_baseline_to_current';
}

export type EventEffect =
    | StockChangeEffect
    | GdpChangeEffect
    | UnemploymentChangeEffect
    | InflationChangeEffect
    | DebtToGdpChangeEffect
    | FiatConfidenceChangeEffect
    | BitcoinPriceChangeEffect
    | BitcoinAdoptionChangeEffect
    | MarketSentimentChangeEffect
    | FearIndexChangeEffect
    | IndustryTamMultiplyEffect
    | IndustryTamCollapseEffect
    | PoliticalStabilityChangeEffect
    | RegulatoryChangeEffect
    | AiAdoptionChangeEffect
    | EnergyCostChangeEffect
    | PopulationChangeEffect
    | TechProgressEventFactorEffect
    | LifeExpectancyChangeEffect
    | TechMilestoneUnlockEffect
    | StructuralRegimeShiftEffect
    | AssetPriceChangeEffect
    | GoldBaselineToCurrentEffect;

export type EventEffectType = EventEffect['type'];

export interface ConditionalEffect {
    probability: number;
    effect: EventEffect;
    description: string;
}

/** When set, all bounds that are defined must hold on `MacroState` for the cascade to be eligible. */
export interface CascadeMacroConditions {
    minUnemploymentRate?: number;
    maxUnemploymentRate?: number;
    minInflationRate?: number;
    maxInflationRate?: number;
    minPoliticalStability?: number;
    maxPoliticalStability?: number;
    minFearIndex?: number;
    maxFearIndex?: number;
    minBitcoinAdoption?: number;
    maxBitcoinAdoption?: number;
    monetaryStandards?: MonetaryStandard[];
}

/** When set, every entry must match resolved policy outcomes for the trigger to participate in rolls. */
export interface CascadePolicyRequirement {
    decisionId: string;
    outcome: 'yes' | 'no';
}

export interface CascadeTrigger {
    targetEvent: string;
    probability: number;
    delay: EventDuration;
    /** If non-empty, trigger is skipped unless all policies match `getResolvedPolicyOutcome`. */
    requiresAllPolicies?: CascadePolicyRequirement[];
    /** If any milestone is listed here, trigger is skipped unless all are achieved. */
    requiresAchievedMilestones?: string[];
    /** If any milestone is achieved, trigger is skipped (e.g. skip struggle after energy is abundant). */
    excludedWhenMilestones?: string[];
    /** Multiply `probability` by each multiplier whose policy outcome matches (default 1). */
    weightMultipliersWhenPolicy?: { decisionId: string; outcome: 'yes' | 'no'; multiplier: number }[];
    /** Macro state window (AND). Omitted bounds are not checked. */
    requiresMacroConditions?: CascadeMacroConditions;
    /** Uniform calendar-day jitter applied after delay resolution (± inclusive); consumes `rng` when queuing. */
    delayJitterDays?: number;
}
