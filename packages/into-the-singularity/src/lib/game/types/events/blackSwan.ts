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
}

export interface PendingCascade {
    eventId: string;
    triggerDate: Date;
}
