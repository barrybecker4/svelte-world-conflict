import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState } from '../../types';
import { queueCascadeTriggers } from '../eventCascades';
import { appendTriggeredEventToLog, activateEvent, findBlackSwanEvent, hasOccurredEvent, isEventActive } from './core';

export function triggerSingularityNearEvent(state: GameState, rng: RandomNumberGenerator): void {
    if (hasOccurredEvent(state, 'singularity_near')) return;
    const event = findBlackSwanEvent('singularity_near');
    if (!event || isEventActive(state, event.id)) return;
    activateEvent(state, event, [], () => rng.next());
    appendTriggeredEventToLog(state, event, 'world_event');
    queueCascadeTriggers(event, state, rng);
}
