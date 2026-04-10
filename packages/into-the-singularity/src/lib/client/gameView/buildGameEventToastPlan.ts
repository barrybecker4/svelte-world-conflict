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

/**
 * Pure description of UI actions for a batch of log events (after `getEventsToToast` filtering).
 */
export function buildGameEventToastPlan(events: GameEvent[]): GameEventToastPlanItem[] {
    const out: GameEventToastPlanItem[] = [];
    for (const event of events) {
        const type = event.type as ToastableEventType;
        const item: GameEventToastPlanItem = {
            eventId: event.id,
            toast: toastPayloadForEvent(event, type)
        };
        if (type === 'patent_discovered') {
            item.sound = SOUNDS.PATENT_ISSUED;
            item.floatingHeadline = { text: 'Patent acquired!', color: '#22c55e' };
        }
        if (type === 'policy_resolved') {
            item.sound = SOUNDS.POLICY_RESULT;
        }
        if (type === 'macro_change') {
            item.sound = SOUNDS.MARKET_SPIKE;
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
