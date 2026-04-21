import type { EventDuration, EventEffect, ConditionalEffect, CascadeTrigger, TradableAsset } from './effects';

/** When any of these policy outcomes are present, this event cannot trigger (roll or cascade). */
export interface BlockedByPolicy {
    decisionId: string;
    outcome: 'yes' | 'no';
}

export interface BlackSwanEvent {
    id: string;
    name: string;
    description: string;
    baseProbability: number;
    prerequisites?: string[];
    blockedByEvents?: string[];
    blockedByPolicy?: BlockedByPolicy[];
    /** If any listed milestone is achieved, this event cannot trigger (random roll or cascade). */
    blockedWhenMilestones?: string[];
    /** Scale roll probability when policy outcome matches; product of all matching modifiers (default 1.0). */
    probabilityModifiersFromPolicy?: { decisionId: string; outcome: 'yes' | 'no'; multiplier: number }[];
    isGood?: boolean;
    severity: 1 | 2 | 3 | 4 | 5;
    duration: EventDuration;
    primaryEffects: EventEffect[];
    secondaryEffects: ConditionalEffect[];
    cascadeTriggers: CascadeTrigger[];
    cascadeMode?: 'independent' | 'exclusive';
    assetsAffected?: TradableAsset[];
    /** If true, this event can trigger again after it has already occurred (e.g. exchange_hack, pandemic). Default false = fire at most once. */
    repeatable?: boolean;
    /** Event ids that must appear in occurredEventIds before this event can trigger (e.g. btc_quantum_proof for bitcoin_standard). */
    requiredOccurredEvents?: string[];
}

export interface ActiveEvent {
    id: string;
    name: string;
    description: string;
    startDate: Date;
    endDate: Date | null;
    severity: 1 | 2 | 3 | 4 | 5;
    appliedEffects: EventEffect[];
    isGood?: boolean;
    /** When set, `gdp_change` / `fiat_confidence_change` from appliedEffects are scaled by linear ease-in progress (elapsed / crisis length). */
    rampLinearEaseIn?: boolean;
    /** Years chosen when duration was `years_random` (used for structural regime alignment and gradual slices). */
    resolvedDurationYears?: number;
    /** Equal quarters over which deferred primary shocks are spread (typically `resolvedDurationYears * 4`). */
    gradualSliceQuartersTotal?: number;
    gradualSliceQuartersApplied?: number;
}

export interface PendingCascade {
    eventId: string;
    triggerDate: Date;
}
