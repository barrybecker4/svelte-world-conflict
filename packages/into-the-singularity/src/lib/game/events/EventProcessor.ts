// Event Processor - Handles black swan event triggering and effects

import type { GameState, ActiveEvent, PendingCascade, EventDuration } from '../types';
import type { EventEffect } from '../types';
import { BLACK_SWAN_EVENTS, getAvailableEvents } from './eventCatalog';
import { applyEventEffect } from './eventEffectHandlers';
import { calculateEndDate } from '../utils/dateUtils';
import { DAYS_PER_YEAR } from '../constants/gameConstants';

/**
 * Alien collaboration can unlock warp_speed or energy_free as a tech gift.
 * Bypasses normal prerequisites.
 */
function applyAlienCollaborationTechUnlock(effect: EventEffect, state: GameState): void {
    if (effect.type !== 'tech_milestone_unlock' || effect.target !== 'warp_speed') return;
    if (state.macro.achievedMilestones.includes('warp_speed')) {
        if (!state.macro.achievedMilestones.includes('energy_free')) {
            state.macro.achievedMilestones.push('energy_free');
        }
    } else {
        state.macro.achievedMilestones.push('warp_speed');
    }
}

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
                if (event.id === 'alien_collaboration' && effect.type === 'tech_milestone_unlock' && effect.target === 'warp_speed') {
                    applyAlienCollaborationTechUnlock(effect, state);
                } else {
                    applyEventEffect(effect, state.macro);
                }
                if (effect.type === 'stock_change' && effect.target !== 'bond_index') {
                    const factors = state.macro.stockIndexEventFactors ?? {};
                    factors[event.id] = (factors[event.id] ?? 1.0) * (effect.factor ?? 1.0);
                    state.macro.stockIndexEventFactors = factors;
                }
            }

            // Roll for secondary effects
            for (const secondary of event.secondaryEffects) {
                if (Math.random() < secondary.probability) {
                    applyEventEffect(secondary.effect, state.macro);
                    activeEvent.appliedEffects.push(secondary.effect);
                    if (secondary.effect.type === 'stock_change' && secondary.effect.target !== 'bond_index') {
                        const factors = state.macro.stockIndexEventFactors ?? {};
                        factors[event.id] = (factors[event.id] ?? 1.0) * (secondary.effect.factor ?? 1.0);
                        state.macro.stockIndexEventFactors = factors;
                    }
                }
            }

            // Queue cascade events
            if (event.cascadeMode === 'exclusive' && event.cascadeTriggers.length > 0) {
                // Mutually exclusive: pick one cascade based on weighted probabilities
                const totalWeight = event.cascadeTriggers.reduce((sum, c) => sum + c.probability, 0);
                if (totalWeight > 0) {
                    const roll = Math.random() * totalWeight;
                    let cumulative = 0;
                    for (const cascade of event.cascadeTriggers) {
                        cumulative += cascade.probability;
                        if (roll <= cumulative) {
                            queueCascadeEvent(cascade, state);
                            break;
                        }
                    }
                }
            } else {
                // Independent: each cascade rolls separately
                for (const cascade of event.cascadeTriggers) {
                    if (Math.random() < cascade.probability) {
                        queueCascadeEvent(cascade, state);
                    }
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
            for (const effect of event.primaryEffects) {
                if (event.id === 'alien_collaboration' && effect.type === 'tech_milestone_unlock' && effect.target === 'warp_speed') {
                    applyAlienCollaborationTechUnlock(effect, state);
                } else {
                    applyEventEffect(effect, state.macro);
                }
                if (effect.type === 'stock_change' && effect.target !== 'bond_index') {
                    const factors = state.macro.stockIndexEventFactors ?? {};
                    factors[event.id] = (factors[event.id] ?? 1.0) * (effect.factor ?? 1.0);
                    state.macro.stockIndexEventFactors = factors;
                }
            }
            // Roll for secondary effects
            for (const secondary of event.secondaryEffects) {
                if (Math.random() < secondary.probability) {
                    applyEventEffect(secondary.effect, state.macro);
                    activeEvent.appliedEffects.push(secondary.effect);
                    if (secondary.effect.type === 'stock_change' && secondary.effect.target !== 'bond_index') {
                        const factors = state.macro.stockIndexEventFactors ?? {};
                        factors[event.id] = (factors[event.id] ?? 1.0) * (secondary.effect.factor ?? 1.0);
                        state.macro.stockIndexEventFactors = factors;
                    }
                }
            }
            // Queue cascade events (cascades can trigger more cascades)
            if (event.cascadeMode === 'exclusive' && event.cascadeTriggers.length > 0) {
                // Mutually exclusive: pick one cascade based on weighted probabilities
                const totalWeight = event.cascadeTriggers.reduce((sum, c) => sum + c.probability, 0);
                if (totalWeight > 0) {
                    const roll = Math.random() * totalWeight;
                    let cumulative = 0;
                    for (const cascade of event.cascadeTriggers) {
                        cumulative += cascade.probability;
                        if (roll <= cumulative) {
                            queueCascadeEvent(cascade, state);
                            break;
                        }
                    }
                }
            } else {
                // Independent: each cascade rolls separately
                for (const cascadeTrigger of event.cascadeTriggers) {
                    if (Math.random() < cascadeTrigger.probability) {
                        queueCascadeEvent(cascadeTrigger, state);
                    }
                }
            }
        }
    }
}

/**
 * Remove expired events from active list and clear their stock index factors
 */
function cleanupExpiredEvents(state: GameState): void {
    const now = state.currentDate;
    const beforeIds = new Set(state.macro.activeEvents.map(e => e.id));
    state.macro.activeEvents = state.macro.activeEvents.filter(event => {
        if (event.endDate === null) {
            return false; // Instant events are removed immediately
        }
        return event.endDate > now;
    });
    const afterIds = new Set(state.macro.activeEvents.map(e => e.id));
    const removedIds = [...beforeIds].filter(id => !afterIds.has(id));
    if (removedIds.length > 0 && state.macro.stockIndexEventFactors) {
        for (const id of removedIds) {
            delete state.macro.stockIndexEventFactors[id];
        }
    }
}
