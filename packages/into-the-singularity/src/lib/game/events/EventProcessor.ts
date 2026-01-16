// Event Processor - Handles black swan event triggering and effects

import type { GameState, ActiveEvent, PendingCascade, EventDuration } from '../types';
import { BLACK_SWAN_EVENTS, getAvailableEvents } from './eventCatalog';
import { applyEventEffect } from './eventEffectHandlers';
import { calculateEndDate } from '../utils/dateUtils';
import { DAYS_PER_YEAR } from '../constants/gameConstants';

/**
 * Process black swan events for a single day
 * Returns list of newly triggered events
 */
export function processBlackSwanEvents(
    state: GameState
): ActiveEvent[] {
    const triggeredEvents: ActiveEvent[] = [];
    const gameYear = state.currentDate.getFullYear();

    // Get available events (prerequisites met)
    const availableEvents = getAvailableEvents(
        {
            achievedMilestones: state.macro.achievedMilestones,
            unemploymentRate: state.macro.unemploymentRate,
        },
        gameYear
    );

    // Check each event for triggering
    for (const event of availableEvents) {
        // Skip if already active
        if (state.macro.activeEvents.some(e => e.id === event.id)) {
            continue;
        }

        // Calculate daily probability
        const adjustedProbability = event.baseProbability * state.config.blackSwanMultiplier;
        const dailyProbability = adjustedProbability / DAYS_PER_YEAR;

        // Roll for trigger
        if (Math.random() < dailyProbability) {
            const activeEvent = triggerEvent(event, state);
            triggeredEvents.push(activeEvent);

            // Apply primary effects
            for (const effect of event.primaryEffects) {
                applyEventEffect(effect, state.macro);
            }

            // Roll for secondary effects
            for (const secondary of event.secondaryEffects) {
                if (Math.random() < secondary.probability) {
                    applyEventEffect(secondary.effect, state.macro);
                    activeEvent.appliedEffects.push(secondary.effect);
                }
            }

            // Queue cascade events
            for (const cascade of event.cascadeTriggers) {
                if (Math.random() < cascade.probability) {
                    queueCascadeEvent(cascade, state);
                }
            }
        }
    }

    // Check for pending cascades
    checkPendingCascades(state);

    // Clean up expired events
    cleanupExpiredEvents(state);

    return triggeredEvents;
}

/**
 * Trigger an event and add it to active events
 */
function triggerEvent(
    event: typeof BLACK_SWAN_EVENTS[0],
    state: GameState
): ActiveEvent {
    const endDate = calculateEndDate(state.currentDate, event.duration);

    const activeEvent: ActiveEvent = {
        id: event.id,
        name: event.name,
        description: event.description,
        startDate: new Date(state.currentDate),
        endDate,
        severity: event.severity,
        appliedEffects: [...event.primaryEffects],
    };

    state.macro.activeEvents.push(activeEvent);

    return activeEvent;
}



/**
 * Queue a cascade event for later triggering
 */
function queueCascadeEvent(
    cascade: { targetEvent: string; delay: EventDuration },
    state: GameState
): void {
    const triggerDate = calculateEndDate(state.currentDate, cascade.delay);
    if (triggerDate) {
        state.macro.pendingCascades.push({
            eventId: cascade.targetEvent,
            triggerDate,
        });
    }
}

/**
 * Check for pending cascade events that should trigger
 */
function checkPendingCascades(state: GameState): void {
    const now = state.currentDate;
    const toTrigger: PendingCascade[] = [];

    for (const cascade of state.macro.pendingCascades) {
        if (cascade.triggerDate <= now) {
            toTrigger.push(cascade);
        }
    }

    // Remove triggered cascades
    state.macro.pendingCascades = state.macro.pendingCascades.filter(
        c => !toTrigger.some(t => t.eventId === c.eventId && t.triggerDate.getTime() === c.triggerDate.getTime())
    );

    // Trigger cascade events
    for (const cascade of toTrigger) {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === cascade.eventId);
        if (event && !state.macro.activeEvents.some(e => e.id === event.id)) {
            const activeEvent = triggerEvent(event, state);
            // Apply primary effects
            for (const effect of event.primaryEffects) {
                applyEventEffect(effect, state.macro);
            }
            // Roll for secondary effects
            for (const secondary of event.secondaryEffects) {
                if (Math.random() < secondary.probability) {
                    applyEventEffect(secondary.effect, state.macro);
                    activeEvent.appliedEffects.push(secondary.effect);
                }
            }
            // Queue cascade events (cascades can trigger more cascades)
            for (const cascadeTrigger of event.cascadeTriggers) {
                if (Math.random() < cascadeTrigger.probability) {
                    queueCascadeEvent(cascadeTrigger, state);
                }
            }
        }
    }
}

/**
 * Remove expired events from active list
 */
function cleanupExpiredEvents(state: GameState): void {
    const now = state.currentDate;
    state.macro.activeEvents = state.macro.activeEvents.filter(event => {
        if (event.endDate === null) {
            return false; // Instant events are removed immediately
        }
        return event.endDate > now;
    });
}
