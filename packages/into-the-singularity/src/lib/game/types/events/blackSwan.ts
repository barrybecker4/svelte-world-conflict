import type { EventDuration, EventEffect, ConditionalEffect, CascadeTrigger, TradableAsset } from './effects';

export interface BlackSwanEvent {
    id: string;
    name: string;
    description: string;
    baseProbability: number;
    prerequisites?: string[];
    blockedByEvents?: string[];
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
