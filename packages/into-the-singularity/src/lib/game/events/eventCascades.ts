// Cascade trigger queueing (exclusive vs independent)

import type { GameState, BlackSwanEvent, CascadeTrigger } from '../types';
import { calculateEndDate } from '../utils/dateUtils';

function pickExclusiveCascade(
    triggers: CascadeTrigger[],
    state: GameState,
    queueCascade: (cascade: CascadeTrigger, s: GameState) => void
): void {
    const totalWeight = triggers.reduce((sum, c) => sum + c.probability, 0);
    if (totalWeight <= 0) return;
    const roll = Math.random() * totalWeight;
    let cumulative = 0;
    for (const cascadeTrigger of triggers) {
        cumulative += cascadeTrigger.probability;
        if (roll <= cumulative) {
            queueCascade(cascadeTrigger, state);
            return;
        }
    }
}

function rollIndependentCascades(
    triggers: CascadeTrigger[],
    state: GameState,
    queueCascade: (cascade: CascadeTrigger, s: GameState) => void
): void {
    for (const cascadeTrigger of triggers) {
        if (Math.random() < cascadeTrigger.probability) {
            queueCascade(cascadeTrigger, state);
        }
    }
}

export function queueCascadeEvent(
    cascade: Pick<CascadeTrigger, 'targetEvent' | 'delay'>,
    state: GameState
): void {
    const triggerDate = calculateEndDate(state.currentDate, cascade.delay);
    if (triggerDate) {
        state.macro.pendingCascades.push({
            eventId: cascade.targetEvent,
            triggerDate
        });
    }
}

export function queueCascadeTriggers(
    event: BlackSwanEvent,
    state: GameState
): void {
    const doQueue = (c: CascadeTrigger, s: GameState) => queueCascadeEvent(c, s);
    if (event.cascadeMode === 'exclusive' && event.cascadeTriggers.length > 0) {
        pickExclusiveCascade(event.cascadeTriggers, state, doQueue);
        return;
    }
    rollIndependentCascades(event.cascadeTriggers, state, doQueue);
}
