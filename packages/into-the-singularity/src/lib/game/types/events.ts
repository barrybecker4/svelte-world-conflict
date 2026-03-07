import type { Industry } from './core';

export type EventDuration =
    | { type: 'instant' }
    | { type: 'days'; count: number }
    | { type: 'weeks'; count: number }
    | { type: 'months'; count: number }
    | { type: 'years'; count: number };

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

export interface CascadeTrigger {
    targetEvent: string;
    probability: number;
    delay: EventDuration;
}

export interface BlackSwanEvent {
    id: string;
    name: string;
    description: string;
    baseProbability: number; // Annual probability (0-1)
    prerequisites?: string[]; // Tech milestone IDs or conditions
    blockedByEvents?: string[]; // Event IDs that prevent this event if any have occurred
    /** If true, event is considered good (e.g. green dialog and Events page). */
    isGood?: boolean;
    severity: 1 | 2 | 3 | 4 | 5;
    duration: EventDuration;
    primaryEffects: EventEffect[];
    secondaryEffects: ConditionalEffect[];
    cascadeTriggers: CascadeTrigger[];
    cascadeMode?: 'independent' | 'exclusive'; // How to handle multiple cascades: independent rolls or pick one
    assetsAffected?: TradableAsset[]; // Assets that receive ongoing return modifiers while event is active
}

export interface ActiveEvent {
    id: string;
    name: string;
    description: string;
    startDate: Date;
    endDate: Date | null; // null for instant events
    severity: 1 | 2 | 3 | 4 | 5;
    appliedEffects: EventEffect[];
    /** If true, event is considered good (e.g. green dialog and Events page). */
    isGood?: boolean;
}

export interface PendingCascade {
    eventId: string;
    triggerDate: Date;
}

export type GameEventType =
    | 'monetary_standard_change'
    | 'world_event'
    | 'macro_change'
    | 'tech_unlock'
    | 'patent_discovered'
    | 'black_swan'
    | 'policy_resolved'
    | 'share_price_warning'
    | 'company_bankrupt'
    | 'player_deal'
    | 'game_end';

export interface GameEvent {
    id: string;
    type: GameEventType;
    timestamp: Date;
    title: string;
    description: string;
    severity?: 1 | 2 | 3 | 4 | 5;
    companyId?: string;
    companyName?: string;
    /** If true, event is considered positive/good (e.g. green in Events page). Set from BlackSwanEvent.isGood for black_swan. */
    isGood?: boolean;
    data?: Record<string, unknown>;
}

/** JSON-serialized form of GameEvent (timestamp as ISO string) */
export type SerializedGameEvent = Omit<GameEvent, 'timestamp'> & { timestamp: string };
