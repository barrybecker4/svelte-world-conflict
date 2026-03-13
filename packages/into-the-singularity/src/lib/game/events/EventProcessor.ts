import type { ActiveEvent, BlackSwanEvent, GameState } from '../types';
import { DAYS_PER_YEAR } from '../constants/gameConstants';
import { getAvailableEvents, getPolicyProbabilityMultiplier } from './eventCatalog';
import { getInflationBasedProbabilityMultiplier } from './inflationProbabilityModifiers';
import { applyPrimaryEffectsForEvent, applySecondaryEffectsForEvent } from './eventEffects';
import { queueCascadeTriggers } from './eventCascades';
import { triggerBitcoinStandardApproachingEvent, triggerBitcoinStandardEvent } from './processor/bitcoinStandard';
import { checkPendingCascades } from './processor/cascades';
import { cleanupExpiredEvents } from './processor/cleanup';
import { activateEvent, isEventActive, isPastGracePeriod } from './processor/core';
import { triggerSingularityNearEvent } from './processor/worldEvents';

function getAvailableEventsForCurrentState(state: GameState): BlackSwanEvent[] {
    const context = {
        achievedMilestones: state.macro.achievedMilestones,
        unemploymentRate: state.macro.unemploymentRate,
        inflationRate: state.macro.inflationRate,
        debtToGdp: state.macro.debtToGdp,
        occurredEventIds: state.macro.occurredEventIds ?? [],
        policyDecisions: state.macro.policyDecisions
    };
    return getAvailableEvents(context);
}

function rollAndTriggerEvents(
    availableEvents: BlackSwanEvent[],
    state: GameState,
    triggeredEvents: ActiveEvent[]
): void {
    for (const event of availableEvents) {
        if (isEventActive(state, event.id)) continue;
        const policyMultiplier = getPolicyProbabilityMultiplier(event, state.macro.policyDecisions);
        const inflationMultiplier = getInflationBasedProbabilityMultiplier(event, state);
        const adjustedProbability =
            event.baseProbability *
            state.config.blackSwanMultiplier *
            policyMultiplier *
            inflationMultiplier;
        const dailyProbability = adjustedProbability / DAYS_PER_YEAR;
        if (Math.random() >= dailyProbability) continue;

        const activeEvent = activateEvent(state, event);
        triggeredEvents.push(activeEvent);
        applyPrimaryEffectsForEvent(event, state);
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
    triggerSingularityNearEvent
};
