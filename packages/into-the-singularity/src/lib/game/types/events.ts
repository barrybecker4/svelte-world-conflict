// Event system type definitions

export type EventDuration =
    | { type: 'instant' }
    | { type: 'days'; count: number }
    | { type: 'weeks'; count: number }
    | { type: 'months'; count: number }
    | { type: 'years'; count: number };

export type TradableAsset = 'stock_index' | 'bond_index' | 'gold' | 'bitcoin' | 'real_estate';

export type EventEffectType =
    | 'stock_change'
    | 'gdp_change'
    | 'unemployment_change'
    | 'inflation_change'
    | 'debt_to_gdp_change'
    | 'fiat_confidence_change'
    | 'bitcoin_price_change'
    | 'bitcoin_adoption_change'
    | 'market_sentiment_change'
    | 'fear_index_change'
    | 'industry_tam_multiply'
    | 'industry_tam_collapse'
    | 'political_stability_change'
    | 'regulatory_change'
    | 'ai_adoption_change'
    | 'energy_cost_change'
    | 'population_change'
    | 'tech_milestone_unlock'
    | 'structural_regime_shift'
    | 'asset_price_change'
    | 'gold_baseline_to_current';

/** Payload for structural_regime_shift: long-term asset return modifiers that decay over time */
export interface StructuralRegimeShiftPayload {
    durationYears: number;
    decayRate: number; // Per year, e.g. 0.2
    assetMultipliers: Partial<Record<TradableAsset, number>>; // Additive annual return modifier, e.g. -0.02 = -2%
}

export interface EventEffect {
    type: EventEffectType;
    target?: string; // Industry, asset name, etc.
    factor?: number; // Multiplier (e.g., 0.85 = -15%)
    absolute?: number; // Absolute change
    description: string;
    structuralRegimeShift?: StructuralRegimeShiftPayload; // For type === 'structural_regime_shift'
}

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
