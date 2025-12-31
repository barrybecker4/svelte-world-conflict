/**
 * Player Event Store
 * Manages player events (buy-property, pay-rent, draw-card, etc.) for display in the event log
 */

import { writable, type Writable } from 'svelte/store';
import type { TokenType } from '$lib/game/entities/gameTypes';

export type PlayerEventType = 
    | 'buy-property' 
    | 'decline-property' 
    | 'pay-rent' 
    | 'pay-tax' 
    | 'draw-card' 
    | 'jail-action';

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
export function addEvent(event: Omit<PlayerEvent, 'id' | 'timestamp' | 'isNew'>): void {
    const newEvent: PlayerEvent = {
        ...event,
        id: generateEventId(),
        timestamp: Date.now(),
        isNew: true
    };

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
    
    playerEvents.set([]);
}

