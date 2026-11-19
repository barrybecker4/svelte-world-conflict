import type { GameEvent } from '#lib/game/types.js';
import { isEventFromThisGame } from './eventLog';
import { isWorldEventDialogId } from './constants/worldEventDialogIds';
import { getEventTimestamp, sortEventLogByTime } from './eventLogTime';

export function shouldToastEvent(e: GameEvent, currentCompanyId: string | null): boolean {
    if (e.type === 'macro_change') {
        return false;
    }
    if (e.type === 'tech_unlock' || e.type === 'player_deal' || e.type === 'policy_resolved') return true;
    if (e.type === 'patent_discovered') {
        return currentCompanyId != null && e.companyId === currentCompanyId;
    }
    if (e.type === 'recurring_buy_year_summary' || e.type === 'recurring_buy_month_summary') {
        return currentCompanyId != null && e.companyId === currentCompanyId;
    }
    if (e.type === 'recurring_buys_cancelled_bitcoin_standard') {
        return currentCompanyId != null && e.companyId === currentCompanyId;
    }
    if (e.type !== 'world_event') return false;
    const eventId = (e.data as { eventId?: string } | undefined)?.eventId;
    if (eventId == null) return true;
    return !isWorldEventDialogId(eventId);
}

/**
 * Returns event log entries that should trigger a toast (world_event excluding dialog ids,
 * tech_unlock, patent_discovered for current company only, policy_resolved). Periodic
 * macro_change events (e.g. inflation / GDP headline updates) are excluded. Entries are from
 * this game, not yet seen, and sorted by timestamp.
 */
export function getEventsToToast(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    seenToastEventIds: Set<string>,
    currentCompanyId: string | null = null
): GameEvent[] {
    const filtered = eventLog.filter(
        e =>
            shouldToastEvent(e, currentCompanyId) &&
            !seenToastEventIds.has(e.id) &&
            isEventFromThisGame(getEventTimestamp(e), gameStartDate)
    );
    return sortEventLogByTime(filtered);
}

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export type ToastableEventType =
    | 'world_event'
    | 'tech_unlock'
    | 'macro_change'
    | 'patent_discovered'
    | 'player_deal'
    | 'policy_resolved'
    | 'recurring_buy_year_summary'
    | 'recurring_buy_month_summary'
    | 'recurring_buys_cancelled_bitcoin_standard';

const EVENT_TYPE_TO_VARIANT: Record<ToastableEventType, ToastVariant> = {
    tech_unlock: 'success',
    patent_discovered: 'success',
    world_event: 'info',
    macro_change: 'info',
    player_deal: 'info',
    policy_resolved: 'info',
    recurring_buy_year_summary: 'info',
    recurring_buy_month_summary: 'info',
    recurring_buys_cancelled_bitcoin_standard: 'info'
};

export function getToastVariantForEventType(type: ToastableEventType): ToastVariant {
    return EVENT_TYPE_TO_VARIANT[type];
}

export type ToastType = 'patent' | 'world' | 'tech' | 'macro' | 'deal' | 'policy';

const EVENT_TYPE_TO_LABEL_AND_TYPE: Record<ToastableEventType, { label: string; toastType: ToastType }> = {
    patent_discovered: { label: 'Patent', toastType: 'patent' },
    world_event: { label: 'World', toastType: 'world' },
    tech_unlock: { label: 'Tech', toastType: 'tech' },
    macro_change: { label: 'Macro', toastType: 'macro' },
    player_deal: { label: 'Deal', toastType: 'deal' },
    policy_resolved: { label: 'Policy', toastType: 'policy' },
    recurring_buy_year_summary: { label: 'Markets', toastType: 'macro' },
    recurring_buy_month_summary: { label: 'Markets', toastType: 'macro' },
    recurring_buys_cancelled_bitcoin_standard: { label: 'Markets', toastType: 'macro' }
};

export function getToastLabelAndType(type: ToastableEventType): { label: string; toastType: ToastType } {
    return EVENT_TYPE_TO_LABEL_AND_TYPE[type];
}
