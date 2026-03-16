import type { GameState, PendingCascade } from '../../types';
import { prerequisiteMet } from '../eventCatalog';
import { applyPrimaryEffectsForEvent, applySecondaryEffectsForEvent } from '../eventEffects';
import { queueCascadeTriggers } from '../eventCascades';
import { triggerBitcoinStandardEvent } from './bitcoinStandard';
import {
    appendTriggeredEventToLog,
    activateEvent,
    findBlackSwanEvent,
    isEventActive
} from './core';

const BITCOIN_STANDARD_PENALTY_CONVERSION_MULTIPLIER = 2;

function createCascadeKey(cascade: PendingCascade): string {
    return `${cascade.eventId}:${cascade.triggerDate.getTime()}`;
}

function takeDueCascades(state: GameState): PendingCascade[] {
    const currentTime = state.currentDate.getTime();
    const dueCascades = state.macro.pendingCascades.filter(
        (cascade) => cascade.triggerDate.getTime() <= currentTime
    );
    if (dueCascades.length === 0) return [];
    const dueCascadeKeys = new Set(dueCascades.map(createCascadeKey));
    state.macro.pendingCascades = state.macro.pendingCascades.filter(
        (cascade) => !dueCascadeKeys.has(createCascadeKey(cascade))
    );
    return dueCascades;
}

function getPrerequisiteContext(state: GameState) {
    return {
        achievedMilestones: state.macro.achievedMilestones,
        unemploymentRate: state.macro.unemploymentRate,
        inflationRate: state.macro.inflationRate,
        debtToGdp: state.macro.debtToGdp
    };
}

function eventCanTriggerFromCascade(state: GameState, eventId: string): boolean {
    const event = findBlackSwanEvent(eventId);
    if (!event) return false;
    if (isEventActive(state, event.id)) return false;

    const occurredEventIds = state.macro.occurredEventIds ?? [];
    if (!event.repeatable && occurredEventIds.includes(eventId)) return false;

    const requiredOccurred = event.requiredOccurredEvents;
    if (
        requiredOccurred?.length &&
        !requiredOccurred.every((id) => occurredEventIds.includes(id))
    ) {
        return false;
    }

    const prerequisiteContext = getPrerequisiteContext(state);
    const prerequisitesMet =
        event.prerequisites == null ||
        event.prerequisites.every((prerequisite) => prerequisiteMet(prerequisite, prerequisiteContext));
    if (!prerequisitesMet) return false;

    const isBlocked =
        event.blockedByEvents != null &&
        event.blockedByEvents.some((blockedEventId) => occurredEventIds.includes(blockedEventId));
    if (isBlocked) return false;

    const policyDecisions = state.macro.policyDecisions;
    if (event.blockedByPolicy != null && policyDecisions?.size) {
        const blockedByPolicy = event.blockedByPolicy.some(
            (b) => policyDecisions.get(b.decisionId)?.outcome === b.outcome
        );
        if (blockedByPolicy) return false;
    }

    return true;
}

function applyCascadeEvent(state: GameState, eventId: string): void {
    if (eventId === 'bitcoin_standard') {
        triggerBitcoinStandardEvent(state, {
            conversionPriceMultiplier: BITCOIN_STANDARD_PENALTY_CONVERSION_MULTIPLIER
        });
        return;
    }

    const event = findBlackSwanEvent(eventId);
    if (!event) return;
    const activeEvent = activateEvent(state, event);
    const logType = event.id === 'singularity' ? 'world_event' : 'black_swan';
    appendTriggeredEventToLog(state, event, logType);
    applyPrimaryEffectsForEvent(event, state);
    applySecondaryEffectsForEvent(event, state, activeEvent);
    queueCascadeTriggers(event, state);
    if (event.id === 'singularity') {
        state.macro.singularityReached = true;
    }
    if (event.id === 'humanity_wipeout' || event.id === 'nuclear_war_extinction') {
        state.macro.extinctionReached = true;
    }
}

export function checkPendingCascades(state: GameState): void {
    const dueCascades = takeDueCascades(state);
    for (const cascade of dueCascades) {
        if (!eventCanTriggerFromCascade(state, cascade.eventId)) continue;
        applyCascadeEvent(state, cascade.eventId);
    }
}
