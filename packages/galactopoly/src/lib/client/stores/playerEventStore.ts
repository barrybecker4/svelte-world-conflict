/**
 * Player Event Store
 * Manages player events (buy-property, pay-rent, draw-card, etc.) for display in the event log
 */

import { writable, type Writable } from 'svelte/store';
import type { TokenType, PlayerEventType } from '#lib/game/entities/gameTypes.js';

// Re-export PlayerEventType for convenience
export type { PlayerEventType };

export interface PlayerEvent {
    id: string;
    timestamp: number;
    playerSlotIndex: number;
    playerName: string;
    playerToken: TokenType;
    eventType: PlayerEventType;
    message: string;
    isNew: boolean;
}

const MAX_EVENTS = 100;

/**
 * Store for player events (newest first)
 */
export const playerEvents: Writable<PlayerEvent[]> = writable([]);

/**
 * Track timeouts for marking events as read
 */
const eventTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Generate unique event ID
 */
function generateEventId(): string {
    return `event-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Add a new event to the store
 * Events are added to the top (beginning) of the array
 */
type AddEventInput = Omit<PlayerEvent, 'id' | 'timestamp' | 'isNew'> | Omit<PlayerEvent, 'isNew'>; // server/broadcast payload includes id+timestamp

/**
 * Track ids we've already shown to avoid duplicates (e.g. API response + WebSocket echo)
 */
const seenEventIds = new Set<string>();

export function addEvent(event: AddEventInput): PlayerEvent | null {
    const eventWithIds = event as Partial<Pick<PlayerEvent, 'id' | 'timestamp'>>;
    const id = eventWithIds.id || generateEventId();
    const timestamp = eventWithIds.timestamp || Date.now();

    if (seenEventIds.has(id)) {
        return null;
    }

    const newEvent: PlayerEvent = {
        ...(event as any),
        id,
        timestamp,
        isNew: true
    };
    seenEventIds.add(id);

    playerEvents.update(events => {
        // Add to beginning of array (newest first)
        const updated = [newEvent, ...events];

        // Remove oldest events if we exceed MAX_EVENTS
        if (updated.length > MAX_EVENTS) {
            // Remove timeouts for events that will be removed
            const removed = updated.slice(MAX_EVENTS);
            removed.forEach(e => {
                const timeout = eventTimeouts.get(e.id);
                if (timeout) {
                    clearTimeout(timeout);
                    eventTimeouts.delete(e.id);
                }
                seenEventIds.delete(e.id);
            });
            return updated.slice(0, MAX_EVENTS);
        }

        return updated;
    });

    // Set timeout to mark event as read after 3 seconds
    const timeout = setTimeout(() => {
        markEventAsRead(newEvent.id);
    }, 3000);

    eventTimeouts.set(newEvent.id, timeout);

    return newEvent;
}

/**
 * Mark an event as read (remove visual emphasis)
 */
export function markEventAsRead(eventId: string): void {
    playerEvents.update(events => {
        return events.map(event => {
            if (event.id === eventId && event.isNew) {
                // Clear timeout if it exists
                const timeout = eventTimeouts.get(eventId);
                if (timeout) {
                    clearTimeout(timeout);
                    eventTimeouts.delete(eventId);
                }
                return { ...event, isNew: false };
            }
            return event;
        });
    });
}

/**
 * Clear all events
 */
export function clearEvents(): void {
    // Clear all timeouts
    eventTimeouts.forEach(timeout => clearTimeout(timeout));
    eventTimeouts.clear();
    seenEventIds.clear();

    playerEvents.set([]);
}

/**
 * Replace the event log from persisted server history (newest first).
 * Restored events are not highlighted as new.
 */
export function hydrateEvents(
    history: Array<Omit<PlayerEvent, 'isNew'> & { isNew?: boolean }> | undefined
): void {
    clearEvents();
    if (!history?.length) return;

    const restored: PlayerEvent[] = history.map(event => {
        seenEventIds.add(event.id);
        return {
            ...event,
            isNew: false
        };
    });

    playerEvents.set(restored);
}
