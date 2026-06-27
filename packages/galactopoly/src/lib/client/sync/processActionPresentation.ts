import type { GalactopolyWireAction } from '$lib/game/actions/types';
import { processNewMovementReplays } from '$lib/client/stores/movementAnimationStore';
import { addEvent } from '$lib/client/stores/playerEventStore';
import { audioSystem, SOUNDS } from '$lib/client/audio';

const processedEventIds = new Set<string>();

export function processActionPresentation(action?: GalactopolyWireAction): void {
    const presentation = action?.presentation;
    if (!presentation) return;

    if (presentation.movementReplays?.length) {
        processNewMovementReplays(presentation.movementReplays);
    }

    for (const event of presentation.playerEvents ?? []) {
        if (processedEventIds.has(event.id)) continue;
        processedEventIds.add(event.id);
        addEvent(event);
        if (event.eventType === 'complete-set') {
            audioSystem.playSound(SOUNDS.SET_COMPLETED).catch(() => {});
        }
    }
}

export function resetPresentationTracking(): void {
    processedEventIds.clear();
}
