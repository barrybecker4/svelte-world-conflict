import { describe, expect, it, vi, beforeEach } from 'vitest';
import { processActionPresentation, resetPresentationTracking } from './processActionPresentation';
import type { GalactopolyWireAction } from '$lib/game/actions/types';

vi.mock('$lib/client/stores/movementAnimationStore', () => ({
    processNewMovementReplays: vi.fn()
}));

vi.mock('$lib/client/stores/playerEventStore', () => ({
    addEvent: vi.fn()
}));

import { processNewMovementReplays } from '$lib/client/stores/movementAnimationStore';
import { addEvent } from '$lib/client/stores/playerEventStore';

describe('processActionPresentation', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        resetPresentationTracking();
    });

    it('processes movement replays from action presentation', () => {
        const action = {
            type: 'roll',
            playerSlot: 0,
            presentation: {
                movementReplays: [
                    {
                        id: 'r1',
                        playerSlotIndex: 0,
                        fromPosition: 10,
                        toPosition: 12,
                        spaces: 2,
                        isDiagonal: false,
                        timestamp: 1
                    }
                ]
            }
        } as GalactopolyWireAction;

        processActionPresentation(action);

        expect(processNewMovementReplays).toHaveBeenCalledWith(action.presentation!.movementReplays);
    });

    it('deduplicates player events by id', () => {
        const action = {
            type: 'buyProperty',
            playerSlot: 0,
            propertyId: 1,
            presentation: {
                playerEvents: [
                    {
                        id: 'pe-1',
                        timestamp: 1,
                        playerSlotIndex: 0,
                        playerName: 'P0',
                        playerToken: 'rocket' as const,
                        eventType: 'buy-property' as const,
                        message: 'bought'
                    }
                ]
            }
        } as GalactopolyWireAction;

        processActionPresentation(action);
        processActionPresentation(action);

        expect(addEvent).toHaveBeenCalledTimes(1);
    });
});
