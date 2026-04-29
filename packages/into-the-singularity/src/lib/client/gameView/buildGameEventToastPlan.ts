import type { GameEvent } from '$lib/game/types';
import { SOUNDS, type SoundType } from '$lib/client/audio/sounds';
import {
    getToastLabelAndType,
    getToastVariantForEventType,
    type ToastVariant,
    type ToastableEventType,
    type ToastType
} from '$lib/client/toastEvents';
import { getToastIconPath } from '$lib/client/eventIconPaths';
import type { Company } from '$lib/game/types';

export interface GameEventToastPlanItem {
    eventId: string;
    sound?: SoundType;
    milestoneHeadline?: { headline: string; subline?: string };
    floatingHeadline?: { text: string; color?: string };
    toast: {
        title: string;
        message: string;
        variant: ToastVariant;
        toastType: ToastType;
        imageUrl: string;
        compact?: boolean;
    };
}

interface ToastPlanContext {
    currentCompany: Company | null;
    companiesById: Map<string, Company>;
}

function toastPayloadForEvent(event: GameEvent, type: ToastableEventType) {
    const { label, toastType } = getToastLabelAndType(type);
    return {
        title: `${label}: ${event.title}`,
        message: event.description ?? '',
        variant: getToastVariantForEventType(type),
        toastType,
        imageUrl: getToastIconPath(toastType),
        compact: true
    };
}

function formatCompetitivePrefix(event: GameEvent, context: ToastPlanContext): string | null {
    const current = context.currentCompany;
    if (!current || !event.companyId || event.companyId === current.id) return null;
    const actor = context.companiesById.get(event.companyId);
    if (!actor) return null;
    if (actor.industry === current.industry) return `Industry rival ${actor.name}: `;
    return null;
}

function formatDeltaFromEventData(event: GameEvent): string | null {
    const data = (event.data ?? {}) as Record<string, unknown>;
    const netWorthDelta = typeof data.netWorthDelta === 'number' ? data.netWorthDelta : null;
    const valuationDelta = typeof data.valuationDelta === 'number' ? data.valuationDelta : null;
    const sharePriceDelta = typeof data.sharePriceDelta === 'number' ? data.sharePriceDelta : null;
    if (netWorthDelta != null && Math.abs(netWorthDelta) > 0) {
        const sign = netWorthDelta >= 0 ? '+' : '';
        return `Net worth ${sign}${Math.round(netWorthDelta).toLocaleString()}`;
    }
    if (valuationDelta != null && Math.abs(valuationDelta) > 0) {
        const sign = valuationDelta >= 0 ? '+' : '';
        return `Valuation ${sign}${Math.round(valuationDelta).toLocaleString()}`;
    }
    if (sharePriceDelta != null && Math.abs(sharePriceDelta) > 0) {
        const sign = sharePriceDelta >= 0 ? '+' : '';
        return `Share price ${sign}${sharePriceDelta.toFixed(2)}`;
    }
    return null;
}

/**
 * Pure description of UI actions for a batch of log events (after `getEventsToToast` filtering).
 */
export function buildGameEventToastPlan(
    events: GameEvent[],
    context: ToastPlanContext = { currentCompany: null, companiesById: new Map() }
): GameEventToastPlanItem[] {
    const out: GameEventToastPlanItem[] = [];
    for (const event of events) {
        const type = event.type as ToastableEventType;
        const item: GameEventToastPlanItem = {
            eventId: event.id,
            toast: toastPayloadForEvent(event, type)
        };
        const competitivePrefix = formatCompetitivePrefix(event, context);
        if (competitivePrefix) {
            item.toast.message = `${competitivePrefix}${item.toast.message}`;
            if (item.toast.variant === 'info') {
                item.toast.variant = 'warning';
            }
        }
        const deltaText = formatDeltaFromEventData(event);
        if (deltaText) {
            item.toast.message = item.toast.message
                ? `${item.toast.message} | ${deltaText}`
                : deltaText;
        }
        if (type === 'patent_discovered') {
            item.sound = SOUNDS.PATENT_ISSUED;
            item.floatingHeadline = { text: 'Patent acquired!', color: '#22c55e' };
        }
        if (type === 'policy_resolved') {
            item.sound = SOUNDS.POLICY_RESULT;
        }
        if (type === 'tech_unlock') {
            const milestone = (event.data as { milestone?: string } | undefined)?.milestone;
            if (milestone === 'agi') {
                item.milestoneHeadline = {
                    headline: 'AGI achieved',
                    subline: 'Artificial General Intelligence has been reached.'
                };
            } else if (milestone === 'singularity') {
                item.milestoneHeadline = {
                    headline: 'The Singularity has been reached',
                    subline: 'The technological singularity has arrived.'
                };
            }
        }
        out.push(item);
    }
    return out;
}
