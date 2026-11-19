import type { Company, ActiveEvent, GameEvent } from '#lib/game/types.js';

export interface PeriodicChecksState {
    lastEventCount: number;
    lastPolicyDebugLog: number;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    seenSharePriceWarningIds: Set<string>;
    lastAcknowledgedSharePriceWarningYear?: number | null;
    seenBankruptcyEventIds: Set<string>;
    seenWorldEventDialogIds: Set<string>;
    seenBlackSwanDialogEventIds: Set<string>;
}

export interface PeriodicChecksResult {
    blackSwanEvents: ActiveEvent[];
    bankruptCompany: Company | null;
    otherPlayerBankruptEvent: GameEvent | null;
    stockPriceWarningEvent: GameEvent | null;
    lastEventCount: number;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    lastPolicyDebugLog: number;
}

export interface BlackSwanResult {
    blackSwanEvents: ActiveEvent[];
    lastEventCount: number;
}

export interface PeriodicChecksResultMutable {
    blackSwanEvents: ActiveEvent[];
    lastEventCount: number;
    bankruptCompany: Company | null;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    otherPlayerBankruptEvent: GameEvent | null;
    stockPriceWarningEvent: GameEvent | null;
}

export interface PeriodicChecksStateRef {
    lastEventCount: number;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    seenSharePriceWarningIds: Set<string>;
    seenBankruptcyEventIds: Set<string>;
    seenWorldEventDialogIds: Set<string>;
    seenBlackSwanDialogEventIds: Set<string>;
}
