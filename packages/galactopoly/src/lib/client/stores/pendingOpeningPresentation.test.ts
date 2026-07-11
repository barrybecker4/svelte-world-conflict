import { describe, expect, it, beforeEach } from 'vitest';
import {
    stashOpeningPresentation,
    takeOpeningPresentation,
    clearOpeningPresentation
} from './pendingOpeningPresentation';
import type { GalactopolyActionPresentation } from '$lib/game/actions/types';

describe('pendingOpeningPresentation', () => {
    beforeEach(() => {
        clearOpeningPresentation();
    });

    it('stashes and consumes presentation for a matching gameId', () => {
        const presentation: GalactopolyActionPresentation = {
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

        stashOpeningPresentation('game-1', presentation);

        expect(takeOpeningPresentation('game-1')).toEqual(presentation);
        expect(takeOpeningPresentation('game-1')).toBeNull();
    });

    it('ignores empty presentation', () => {
        stashOpeningPresentation('game-1', {});
        expect(takeOpeningPresentation('game-1')).toBeNull();
    });

    it('does not return presentation for a different gameId', () => {
        stashOpeningPresentation('game-1', {
            movementReplays: [
                {
                    id: 'r1',
                    playerSlotIndex: 0,
                    fromPosition: 0,
                    toPosition: 3,
                    spaces: 3,
                    isDiagonal: false,
                    timestamp: 1
                }
            ]
        });

        expect(takeOpeningPresentation('game-2')).toBeNull();
        expect(takeOpeningPresentation('game-1')).not.toBeNull();
    });
});
