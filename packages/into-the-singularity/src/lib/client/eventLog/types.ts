import type { ActiveEvent } from '#lib/game/types.js';

export interface BlackSwanStateRef {
    seenWorldEventDialogIds: Set<string>;
    seenBlackSwanDialogEventIds: Set<string>;
}

export interface BlackSwanResultMutable {
    blackSwanEvents: ActiveEvent[];
}

export interface MacroForWorldEvent {
    monetaryStandard?: string;
    pendingCascades?: { eventId: string; triggerDate: Date | string }[];
    plannedBitcoinStandardDate?: Date | string;
}
