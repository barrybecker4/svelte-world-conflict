// Cascade trigger queueing (exclusive vs independent)

import type { GameState, BlackSwanEvent, CascadeTrigger } from '../types';
import { calculateEndDate } from '../utils/dateUtils';
import { DYSTOPIA_CASCADE_EVENT_IDS } from './definitions/dystopiaCascadeEvents';

/** Exported for tests; true when parent or target is in the dystopia cascade catalog. */
export function cascadeUsesNegativeOutcomeBias(parent: BlackSwanEvent, c: CascadeTrigger): boolean {
    return DYSTOPIA_CASCADE_EVENT_IDS.has(parent.id) || DYSTOPIA_CASCADE_EVENT_IDS.has(c.targetEvent);
}

/** Exclusive-mode weight (may exceed 1 when bias is above 1). */
export function scaledExclusiveCascadeWeight(parent: BlackSwanEvent, c: CascadeTrigger, bias: number): number {
    if (!cascadeUsesNegativeOutcomeBias(parent, c)) return c.probability;
    return c.probability * bias;
}

/** Independent-mode Bernoulli probability, capped at 1. */
export function scaledIndependentCascadeProbability(
    parent: BlackSwanEvent,
    c: CascadeTrigger,
    bias: number
): number {
    if (!cascadeUsesNegativeOutcomeBias(parent, c)) return c.probability;
    return Math.min(1, c.probability * bias);
}

function pickExclusiveCascade(
    parent: BlackSwanEvent,
    triggers: CascadeTrigger[],
    state: GameState,
    queueCascade: (cascade: CascadeTrigger, s: GameState) => void
): void {
    const bias = state.config.negativeOutcomeBias;
    const totalWeight = triggers.reduce((sum, c) => sum + scaledExclusiveCascadeWeight(parent, c, bias), 0);
    if (totalWeight <= 0) return;
    const roll = Math.random() * totalWeight;
    let cumulative = 0;
    for (const cascadeTrigger of triggers) {
        cumulative += scaledExclusiveCascadeWeight(parent, cascadeTrigger, bias);
        if (roll <= cumulative) {
            queueCascade(cascadeTrigger, state);
            return;
        }
    }
}

function rollIndependentCascades(
    parent: BlackSwanEvent,
    triggers: CascadeTrigger[],
    state: GameState,
    queueCascade: (cascade: CascadeTrigger, s: GameState) => void
): void {
    const bias = state.config.negativeOutcomeBias;
    for (const cascadeTrigger of triggers) {
        if (Math.random() < scaledIndependentCascadeProbability(parent, cascadeTrigger, bias)) {
            queueCascade(cascadeTrigger, state);
        }
    }
}

export function queueCascadeEvent(cascade: Pick<CascadeTrigger, 'targetEvent' | 'delay'>, state: GameState): void {
    const triggerDate = calculateEndDate(state.currentDate, cascade.delay);
    if (triggerDate) {
        state.macro.pendingCascades.push({
            eventId: cascade.targetEvent,
            triggerDate
        });
    }
}

export function queueCascadeTriggers(event: BlackSwanEvent, state: GameState): void {
    const doQueue = (c: CascadeTrigger, s: GameState) => queueCascadeEvent(c, s);
    if (event.cascadeMode === 'exclusive' && event.cascadeTriggers.length > 0) {
        pickExclusiveCascade(event, event.cascadeTriggers, state, doQueue);
        return;
    }
    rollIndependentCascades(event, event.cascadeTriggers, state, doQueue);
}
