import { describe, it, expect, beforeEach, vi } from 'vitest';
import { get } from 'svelte/store';
import { resetClientSessionState } from './resetClientSessionState';
import { movementAnimations, queueMovementReplay } from './stores/movementAnimationStore';
import { getPendingStartQueueLength, isReplayProcessed } from './stores/movementAnimation/queueManager';
import {
    configureTurnBanners,
    showOtherPlayerTurnBanner,
    otherPlayerTurnBanner,
    getLastOtherPlayerBannerSlot,
    resetTurnBannerStoreForTests
} from './stores/turnBannerStore';
import type { MovementReplay } from '#lib/game/entities/gameTypes.js';
import type { TokenType } from '#lib/game/entities/gameTypes.js';

vi.mock('#lib/client/audio/index.js', () => ({
    audioSystem: { playSound: vi.fn().mockResolvedValue(undefined) },
    SOUNDS: { PIECE_MOVE: 'piece-move', SET_COMPLETED: 'set' }
}));

function replay(id: string): MovementReplay {
    return {
        id,
        playerSlotIndex: 1,
        fromPosition: 0,
        toPosition: 5,
        spaces: 5,
        isDiagonal: false,
        diceRoll: { die1: 2, die2: 3, total: 5 },
        timestamp: Date.now()
    };
}

describe('resetClientSessionState', () => {
    beforeEach(() => {
        resetTurnBannerStoreForTests();
        resetClientSessionState();
        vi.useFakeTimers();
    });

    it('clears movement animations and queue so prior-game replays do not resume', () => {
        queueMovementReplay(replay('old-game-move'));
        expect(get(movementAnimations).size).toBeGreaterThan(0);
        expect(isReplayProcessed('old-game-move')).toBe(true);

        resetClientSessionState();

        expect(get(movementAnimations).size).toBe(0);
        expect(getPendingStartQueueLength()).toBe(0);
        expect(isReplayProcessed('old-game-move')).toBe(false);

        // Same id can be queued again in a new session
        queueMovementReplay(replay('old-game-move'));
        expect(get(movementAnimations).has('old-game-move')).toBe(true);
    });

    it('completes an in-flight other-player banner instead of leaving the queue hung', async () => {
        configureTurnBanners({
            getLocalPlayerSlot: () => 0,
            getPlayerBySlot: () => ({
                name: 'AI',
                slotIndex: 1,
                color: '#0f0',
                token: 'rocket' as TokenType
            })
        });

        const done = vi.fn();
        const pending = showOtherPlayerTurnBanner(1).then(done);
        expect(get(otherPlayerTurnBanner)?.name).toBe('AI');

        resetClientSessionState();

        await pending;
        expect(done).toHaveBeenCalled();
        expect(get(otherPlayerTurnBanner)).toBeNull();
        expect(getLastOtherPlayerBannerSlot()).toBeNull();
    });
});
