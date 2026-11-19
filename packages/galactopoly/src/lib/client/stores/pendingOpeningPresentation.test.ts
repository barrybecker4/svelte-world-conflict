import { describe, expect, it, beforeEach } from 'vitest';
import { get } from 'svelte/store';
import {
    stashOpeningPresentation,
    takeOpeningPresentation,
    clearOpeningPresentation
} from './pendingOpeningPresentation';
import {
    processPresentation,
    resetPresentationTracking
} from '#lib/client/sync/processActionPresentation.js';
import {
    clearAllMovementAnimations,
    movementAnimations
} from '#lib/client/stores/movementAnimationStore.js';
import type { GalactopolyActionPresentation } from '#lib/game/actions/types.js';

const samplePresentation: GalactopolyActionPresentation = {
    movementReplays: [
        {
            id: 'r1',
            playerSlotIndex: 0,
            fromPosition: 0,
            toPosition: 5,
            spaces: 5,
            isDiagonal: false,
            timestamp: 1
        }
    ]
};

const hasSessionStorage = typeof globalThis.sessionStorage !== 'undefined';

describe('pendingOpeningPresentation', () => {
    beforeEach(() => {
        clearOpeningPresentation();
        clearAllMovementAnimations();
        resetPresentationTracking();
    });

    it('stashes and consumes presentation for a matching gameId', () => {
        stashOpeningPresentation('game-1', samplePresentation);

        expect(takeOpeningPresentation('game-1')).toEqual(samplePresentation);
        expect(takeOpeningPresentation('game-1')).toBeNull();
    });

    it('ignores empty presentation', () => {
        stashOpeningPresentation('game-1', {});
        expect(takeOpeningPresentation('game-1')).toBeNull();
    });

    it('does not return presentation for a different gameId', () => {
        stashOpeningPresentation('game-1', samplePresentation);

        expect(takeOpeningPresentation('game-2')).toBeNull();
        expect(takeOpeningPresentation('game-1')).not.toBeNull();
    });

    it.skipIf(!hasSessionStorage)(
        'recovers from sessionStorage when memory stash was lost',
        () => {
            sessionStorage.setItem(
                'galactopoly-opening-presentation:game-1',
                JSON.stringify(samplePresentation)
            );

            expect(takeOpeningPresentation('game-1')).toEqual(samplePresentation);
            expect(takeOpeningPresentation('game-1')).toBeNull();
        }
    );

    it('does not re-stash after presentation was consumed', () => {
        stashOpeningPresentation('game-1', samplePresentation);
        expect(takeOpeningPresentation('game-1')).not.toBeNull();

        stashOpeningPresentation('game-1', samplePresentation);
        expect(takeOpeningPresentation('game-1')).toBeNull();
    });

    it('GET openingPresentation → stash → first hydrate queues replays; second hydrate does not wipe', () => {
        const gameId = 'gp-opening';
        let localState: object | null = null;

        const setGameState = (s: object) => {
            const isFirstHydrate = !localState;
            if (isFirstHydrate) {
                clearAllMovementAnimations();
                resetPresentationTracking();
            }
            localState = s;
            if (isFirstHydrate) {
                const opening = takeOpeningPresentation(gameId);
                if (opening) processPresentation(opening);
            }
        };

        // useGameLoad stashes from GET before setGameState
        stashOpeningPresentation(gameId, samplePresentation);
        setGameState({ currentPlayerSlot: 3 });
        expect(get(movementAnimations).size).toBeGreaterThan(0);

        const sizeAfterFirst = get(movementAnimations).size;
        // GET still returns openingPresentation; stash no-ops once consumed
        stashOpeningPresentation(gameId, samplePresentation);
        setGameState({ currentPlayerSlot: 3 });
        expect(get(movementAnimations).size).toBe(sizeAfterFirst);
    });
});
