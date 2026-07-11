import type { GalactopolyActionPresentation, GalactopolyWireAction } from '$lib/game/actions/types';
import { processNewMovementReplays } from '$lib/client/stores/movementAnimationStore';
import {
    queueDeferredPlayerEvent,
    resetDeferredPresentation,
    shouldDeferPlayerEvent
} from '$lib/client/stores/deferredPresentationStore';
import { addEvent } from '$lib/client/stores/playerEventStore';
import { audioSystem, SOUNDS } from '$lib/client/audio';

const processedEventIds = new Set<string>();

export function processPresentation(presentation?: GalactopolyActionPresentation): void {
    if (!presentation) return;

    const hasMovementReplays = (presentation.movementReplays?.length ?? 0) > 0;

    if (hasMovementReplays) {
        processNewMovementReplays(presentation.movementReplays!);
    }

    for (const event of presentation.playerEvents ?? []) {
        if (processedEventIds.has(event.id)) continue;
        processedEventIds.add(event.id);

        if (shouldDeferPlayerEvent(event.eventType, hasMovementReplays)) {
            queueDeferredPlayerEvent(event);
            continue;
        }

        addEvent(event);
        if (event.eventType === 'complete-set') {
            audioSystem.playSound(SOUNDS.SET_COMPLETED).catch(() => {});
        }
    }
}

export function processActionPresentation(action?: GalactopolyWireAction): void {
    processPresentation(action?.presentation);
}

export function resetPresentationTracking(): void {
    processedEventIds.clear();
    resetDeferredPresentation();
}
