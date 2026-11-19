import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
    processActionPresentation,
    processPresentation,
    resetPresentationTracking
} from './processActionPresentation';
import type { GalactopolyWireAction } from '#lib/game/actions/types.js';

vi.mock('#lib/client/stores/movementAnimationStore.js', () => ({
    processNewMovementReplays: vi.fn()
}));

vi.mock('#lib/client/stores/playerEventStore.js', () => ({
    addEvent: vi.fn()
}));

import { processNewMovementReplays } from '#lib/client/stores/movementAnimationStore.js';
import { addEvent } from '#lib/client/stores/playerEventStore.js';
import {
    stashOpeningPresentation,
    takeOpeningPresentation,
    clearOpeningPresentation
} from '#lib/client/stores/pendingOpeningPresentation.js';

describe('processActionPresentation', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        resetPresentationTracking();
        clearOpeningPresentation();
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

    it('queues opening AI presentation before initial state apply (create → load)', () => {
        const presentation = {
            movementReplays: [
                {
                    id: 'opening-ai-move',
                    playerSlotIndex: 1,
                    fromPosition: 0,
                    toPosition: 7,
                    spaces: 7,
                    isDiagonal: false,
                    diceRoll: { die1: 3, die2: 4, total: 7 },
                    timestamp: 1
                }
            ]
        };

        stashOpeningPresentation('gp-abc', presentation);

        // Mirrors GalactopolyGame loadGame setGameState ordering (state, then opening replay)
        resetPresentationTracking();
        const opening = takeOpeningPresentation('gp-abc');
        expect(opening).toEqual(presentation);
        processPresentation(opening!);

        expect(processNewMovementReplays).toHaveBeenCalledWith(presentation.movementReplays);
    });
});
