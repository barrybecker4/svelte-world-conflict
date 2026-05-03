import type { ActiveEvent, BlackSwanEvent, GameState } from '../types';
import { computeAdjustedDailyBlackSwanProbability, getAvailableEventsForCurrentState } from './blackSwanRiskDeck';
import { applyPrimaryEffectsForEvent, applySecondaryEffectsForEvent } from './eventEffects';
import { queueCascadeTriggers } from './eventCascades';
import {
    triggerBitcoinStandardApproachingEvent,
    triggerBitcoinStandardEvent,
    triggerBitcoinTransitionClock
} from './processor/bitcoinStandard';
import { checkPendingCascades } from './processor/cascades';
import { cleanupExpiredEvents } from './processor/cleanup';
import { activateEvent, isEventActive, isPastGracePeriod } from './processor/core';
import {
    applyGradualMultiYearActivationEffects,
    isMultiYearGradualEventId
} from './processor/multiYearGradualBlackSwan';
import { triggerSingularityNearEvent } from './processor/worldEvents';

function rollAndTriggerEvents(
    availableEvents: BlackSwanEvent[],
    state: GameState,
    triggeredEvents: ActiveEvent[]
): void {
    for (const event of availableEvents) {
        if (isEventActive(state, event.id)) continue;
        const dailyProbability = computeAdjustedDailyBlackSwanProbability(event, state);
        if (Math.random() >= dailyProbability) continue;

        const activeEvent = activateEvent(state, event);
        triggeredEvents.push(activeEvent);
        if (isMultiYearGradualEventId(event.id)) {
            applyGradualMultiYearActivationEffects(event, state, activeEvent);
        } else {
            applyPrimaryEffectsForEvent(event, state);
        }
        applySecondaryEffectsForEvent(event, state, activeEvent);
        queueCascadeTriggers(event, state);
    }
}

/**
 * Process black swan events for a single day
 * Returns list of newly triggered events.
 * No new event rolls or cascade triggers fire during the grace period after game start.
 */
export function processBlackSwanEvents(state: GameState): ActiveEvent[] {
    const triggeredEvents: ActiveEvent[] = [];
    if (!isPastGracePeriod(state)) {
        cleanupExpiredEvents(state);
        return triggeredEvents;
    }
    const availableEvents = getAvailableEventsForCurrentState(state);
    rollAndTriggerEvents(availableEvents, state, triggeredEvents);
    checkPendingCascades(state);
    cleanupExpiredEvents(state);
    return triggeredEvents;
}

export {
    cleanupExpiredEvents,
    triggerBitcoinStandardApproachingEvent,
    triggerBitcoinStandardEvent,
    triggerBitcoinTransitionClock,
    triggerSingularityNearEvent
};
