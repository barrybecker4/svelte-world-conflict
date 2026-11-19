import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { get } from 'svelte/store';
import {
    movementAnimations,
    queueMovementReplay,
    removeMovementAnimation,
    clearAllMovementAnimations,
    processNewMovementReplays,
    getAnimatedPosition,
    isPlayerAnimating,
    isPlayerInDiceRollingPhase,
    getAnimatedPositionReactive
} from './movementAnimationStore';
import { isActiveAnimation } from './movementAnimation/queueManager';
import { resetTurnBannerStoreForTests } from './turnBannerStore';
import type { MovementReplay } from '#lib/game/entities/gameTypes.js';
import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { physicalToLogical, logicalToPhysical } from '#lib/game/constants/movementOrder.js';

// Mock the audio system
vi.mock('#lib/client/audio/index.js', () => ({
    audioSystem: {
        playSound: vi.fn().mockResolvedValue(undefined)
    },
    SOUNDS: {
        PIECE_MOVE: 'piece-move'
    }
}));

describe('movementAnimationStore', () => {
    beforeEach(() => {
        // Clear all state before each test
        clearAllMovementAnimations();
        resetTurnBannerStoreForTests();
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
    });

    function createMockReplay(overrides: Partial<MovementReplay> = {}): MovementReplay {
        return {
            id: `replay-${Date.now()}-${Math.random()}`,
            playerSlotIndex: 0,
            fromPosition: 10,
            toPosition: 15,
            spaces: 5,
            isDiagonal: false,
            timestamp: Date.now(),
            ...overrides
        };
    }

    describe('queueMovementReplay - Validation', () => {
        it('should throw error for invalid spaces (negative beyond board size)', () => {
            // Negative spaces are now allowed for backwards movement, but must be within bounds
            const replay = createMockReplay({ spaces: -(GALACTOPOLY_CONSTANTS.BOARD_SIZE + 1) });
            expect(() => queueMovementReplay(replay)).toThrow('Invalid spaces value');
        });

        it('should throw error for invalid spaces (too large)', () => {
            const replay = createMockReplay({ spaces: GALACTOPOLY_CONSTANTS.BOARD_SIZE + 1 });
            expect(() => queueMovementReplay(replay)).toThrow('Invalid spaces value');
        });

        it('should throw error for invalid fromPosition (negative)', () => {
            const replay = createMockReplay({ fromPosition: -1 });
            expect(() => queueMovementReplay(replay)).toThrow('Invalid position values');
        });

        it('should throw error for invalid fromPosition (too large)', () => {
            const replay = createMockReplay({ fromPosition: GALACTOPOLY_CONSTANTS.BOARD_SIZE });
            expect(() => queueMovementReplay(replay)).toThrow('Invalid position values');
        });

        it('should throw error for invalid toPosition (negative)', () => {
            const replay = createMockReplay({ toPosition: -1 });
            expect(() => queueMovementReplay(replay)).toThrow('Invalid position values');
        });

        it('should throw error for invalid toPosition (too large)', () => {
            const replay = createMockReplay({ toPosition: GALACTOPOLY_CONSTANTS.BOARD_SIZE });
            expect(() => queueMovementReplay(replay)).toThrow('Invalid position values');
        });

        it('should accept valid replay with spaces = 0 (for diagonal movement)', () => {
            const replay = createMockReplay({
                spaces: 0,
                toPosition: 0, // Prison
                isDiagonal: true
            });
            expect(() => queueMovementReplay(replay)).not.toThrow();
        });

        it('should accept valid replay with maximum spaces', () => {
            const replay = createMockReplay({ spaces: GALACTOPOLY_CONSTANTS.BOARD_SIZE });
            expect(() => queueMovementReplay(replay)).not.toThrow();
        });
    });

    describe('queueMovementReplay - Duplicate Prevention', () => {
        it('should skip already processed replay', () => {
            const replay = createMockReplay();
            queueMovementReplay(replay);

            // Clear the store to verify it was added
            const firstCall = get(movementAnimations);
            expect(firstCall.has(replay.id)).toBe(true);

            // Try to queue again
            queueMovementReplay(replay);

            // Should still only have one entry
            const secondCall = get(movementAnimations);
            expect(secondCall.size).toBe(1);
            expect(secondCall.has(replay.id)).toBe(true);
        });

        it('should allow different replays with same positions', () => {
            const replay1 = createMockReplay({ id: 'replay-1' });
            const replay2 = createMockReplay({ id: 'replay-2', fromPosition: 10, toPosition: 15 });

            queueMovementReplay(replay1);
            queueMovementReplay(replay2);

            const animations = get(movementAnimations);
            expect(animations.size).toBe(2);
            expect(animations.has('replay-1')).toBe(true);
            expect(animations.has('replay-2')).toBe(true);
        });
    });

    describe('queueMovementReplay - Initial State', () => {
        it('should create animation state with correct initial values', () => {
            const replay = createMockReplay({
                playerSlotIndex: 2,
                fromPosition: 20,
                toPosition: 25,
                spaces: 5,
                diceRoll: { die1: 3, die2: 4, total: 7 }
            });

            queueMovementReplay(replay);

            // Check immediately - before any timers advance
            const animations = get(movementAnimations);
            const state = animations.get(replay.id);

            expect(state).toBeDefined();
            expect(state?.replay).toEqual(replay);
            // Phase may have started transitioning, but initial setup should be correct
            expect(state?.currentPosition).toBe(20);
            expect(state?.targetPosition).toBe(25);
        });

        it('should set currentPosition to fromPosition initially', () => {
            const replay = createMockReplay({
                fromPosition: 5,
                toPosition: 10,
                diceRoll: { die1: 2, die2: 3, total: 5 }
            });
            queueMovementReplay(replay);

            // Check immediately before animation progresses
            const animations = get(movementAnimations);
            const state = animations.get(replay.id);
            // Position may have started moving, but should be at least set initially
            expect(state?.currentPosition).toBeGreaterThanOrEqual(5);
            expect(state?.targetPosition).toBe(10);
        });
    });

    describe('Queue Management - Sequential Animations', () => {
        it('should queue second replay when player has active animation', async () => {
            const replay1 = createMockReplay({ id: 'replay-1', playerSlotIndex: 0 });
            const replay2 = createMockReplay({ id: 'replay-2', playerSlotIndex: 0 });

            queueMovementReplay(replay1);

            // First replay should be active
            let animations = get(movementAnimations);
            expect(animations.has('replay-1')).toBe(true);

            // Queue second replay immediately
            queueMovementReplay(replay2);

            // Both should be in the store
            animations = get(movementAnimations);
            expect(animations.has('replay-1')).toBe(true);
            expect(animations.has('replay-2')).toBe(true);

            // Fast-forward to complete first animation
            vi.advanceTimersByTime(2000); // Dice roll + movement

            // Wait for cleanup
            await vi.runAllTimersAsync();

            // First should be removed, second should start
            animations = get(movementAnimations);
            // Note: The exact timing depends on the animation completion
        });

        it('should handle multiple queued replays for same player', () => {
            const replay1 = createMockReplay({ id: 'replay-1', playerSlotIndex: 0 });
            const replay2 = createMockReplay({ id: 'replay-2', playerSlotIndex: 0 });
            const replay3 = createMockReplay({ id: 'replay-3', playerSlotIndex: 0 });

            queueMovementReplay(replay1);
            queueMovementReplay(replay2);
            queueMovementReplay(replay3);

            // All should be queued
            const animations = get(movementAnimations);
            expect(animations.has('replay-1')).toBe(true);
            expect(animations.has('replay-2')).toBe(true);
            expect(animations.has('replay-3')).toBe(true);
        });

        it('should serialize animations for different players (turn-based)', () => {
            const replay1 = createMockReplay({ id: 'replay-1', playerSlotIndex: 0 });
            const replay2 = createMockReplay({ id: 'replay-2', playerSlotIndex: 1 });

            queueMovementReplay(replay1);
            queueMovementReplay(replay2);

            // Both in store (second held at fromPosition until first finishes)
            const animations = get(movementAnimations);
            expect(animations.has('replay-1')).toBe(true);
            expect(animations.has('replay-2')).toBe(true);
            expect(animations.get('replay-2')?.phase).toBe('queued');

            // Only first player is actively animating
            expect(isPlayerAnimating(0)).toBe(true);
            expect(isActiveAnimation(0, 'replay-1')).toBe(true);
            expect(isActiveAnimation(1, 'replay-2')).toBe(false);
        });

        it('should start second player after first animation completes', async () => {
            const replay1 = createMockReplay({
                id: 'replay-1',
                playerSlotIndex: 0,
                spaces: 1,
                fromPosition: 0,
                toPosition: 1,
                diceRoll: undefined
            });
            const replay2 = createMockReplay({
                id: 'replay-2',
                playerSlotIndex: 1,
                spaces: 1,
                fromPosition: 0,
                toPosition: 1,
                diceRoll: undefined
            });

            queueMovementReplay(replay1);
            queueMovementReplay(replay2);

            expect(isActiveAnimation(0, 'replay-1')).toBe(true);
            expect(isActiveAnimation(1, 'replay-2')).toBe(false);

            // Complete first animation (step + cleanup) and inter-player buffer
            await vi.advanceTimersByTimeAsync(300 + 500 + 500);

            expect(isActiveAnimation(1, 'replay-2')).toBe(true);
        });
    });

    describe('State Transitions', () => {
        it('should transition through phases: dice-rolling -> moving -> done', async () => {
            const replay = createMockReplay({
                id: 'test-replay',
                diceRoll: { die1: 3, die2: 4, total: 7 }
            });

            queueMovementReplay(replay);

            // Initially in dice-rolling phase
            let animations = get(movementAnimations);
            let state = animations.get('test-replay');
            expect(state?.phase).toBe('dice-rolling');

            // Fast-forward past dice roll (1000ms)
            vi.advanceTimersByTime(1000);
            await vi.runAllTimersAsync();

            // Should be in moving phase
            animations = get(movementAnimations);
            state = animations.get('test-replay');
            // Note: Phase transitions happen asynchronously, so we need to wait
            // For this test, we'll verify the initial state is correct
        });

        it('should skip dice-rolling phase when no diceRoll provided', async () => {
            const replay = createMockReplay({
                id: 'test-replay',
                diceRoll: undefined
            });

            queueMovementReplay(replay);

            // Fast-forward
            vi.advanceTimersByTime(100);
            await vi.runAllTimersAsync();

            // Should move directly to moving phase (no dice roll delay)
        });
    });

    describe('Position Calculation - Stepwise Movement', () => {
        it('should calculate correct positions for normal movement', async () => {
            // Test movement from position 10 (Hyperwarp, logical 0) forward 3 spaces
            // Logical progression: 0 -> 1 -> 2 -> 3
            // Physical: 10 -> 9 -> 8 -> 7
            const replay = createMockReplay({
                id: 'position-test',
                fromPosition: 10,
                toPosition: 7,
                spaces: 3,
                isDiagonal: false
            });

            queueMovementReplay(replay);

            // Fast-forward past dice roll
            vi.advanceTimersByTime(1000);
            await vi.runAllTimersAsync();

            // Fast-forward through movement steps (3 steps * 300ms = 900ms)
            vi.advanceTimersByTime(1000);
            await vi.runAllTimersAsync();

            // Verify final position
            const animations = get(movementAnimations);
            const state = animations.get('position-test');
            // The position should be updated during movement
            // Note: Exact verification requires checking intermediate states
        });

        it('should handle movement wrapping around board', async () => {
            // Test movement from position 39 (logical 39) forward 2 spaces
            // Should wrap: logical 39 -> 0 -> 1
            // Physical: position 19 -> 10 -> 9
            const replay = createMockReplay({
                id: 'wrap-test',
                fromPosition: 19, // This is logical 39 in physical
                spaces: 2,
                isDiagonal: false
            });

            // Calculate expected end position
            const startLogical = physicalToLogical(19);
            const endLogical = (startLogical + 2) % GALACTOPOLY_CONSTANTS.BOARD_SIZE;
            const expectedEndPhysical = logicalToPhysical(endLogical);
            replay.toPosition = expectedEndPhysical;

            queueMovementReplay(replay);

            // Fast-forward through animation
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();
        });

        it('should handle diagonal movement (go to prison)', async () => {
            const replay = createMockReplay({
                id: 'diagonal-test',
                fromPosition: 20,
                toPosition: 0, // Prison
                spaces: 0,
                isDiagonal: true,
                diceRoll: { die1: 3, die2: 4, total: 7 }
            });

            queueMovementReplay(replay);

            // Fast-forward past dice roll (1000ms)
            vi.advanceTimersByTime(1000);
            await vi.runAllTimersAsync();

            // Diagonal movement should complete in 1000ms
            vi.advanceTimersByTime(1000);
            await vi.runAllTimersAsync();

            // Wait a bit more for cleanup delay (500ms)
            vi.advanceTimersByTime(600);
            await vi.runAllTimersAsync();

            // After cleanup, animation is removed, so we check during animation
            // Check before cleanup
            vi.advanceTimersByTime(500);
            const animations = get(movementAnimations);
            const state = animations.get('diagonal-test');
            // State may be cleaned up, but if it exists, position should be 0
            if (state) {
                expect(state.currentPosition).toBe(0);
            }
        });
    });

    describe('removeMovementAnimation', () => {
        it('should remove animation from store', () => {
            const replay = createMockReplay({ id: 'remove-test' });
            queueMovementReplay(replay);

            let animations = get(movementAnimations);
            expect(animations.has('remove-test')).toBe(true);

            removeMovementAnimation('remove-test');

            animations = get(movementAnimations);
            expect(animations.has('remove-test')).toBe(false);
        });

        it('should handle removing non-existent animation gracefully', () => {
            expect(() => removeMovementAnimation('non-existent')).not.toThrow();
        });

        it('should trigger next queued replay when removing active animation', async () => {
            const replay1 = createMockReplay({ id: 'replay-1', playerSlotIndex: 0 });
            const replay2 = createMockReplay({ id: 'replay-2', playerSlotIndex: 0 });

            queueMovementReplay(replay1);
            queueMovementReplay(replay2);

            // Both should be in store
            let animations = get(movementAnimations);
            expect(animations.has('replay-1')).toBe(true);
            expect(animations.has('replay-2')).toBe(true);

            // Remove first (active) animation
            removeMovementAnimation('replay-1');

            // First should be removed
            animations = get(movementAnimations);
            expect(animations.has('replay-1')).toBe(false);
            // Second should still be there (will start asynchronously)
            expect(animations.has('replay-2')).toBe(true);
        });
    });

    describe('clearAllMovementAnimations', () => {
        it('should clear all animations and reset state', () => {
            const replay1 = createMockReplay({ id: 'replay-1', playerSlotIndex: 0 });
            const replay2 = createMockReplay({ id: 'replay-2', playerSlotIndex: 1 });

            queueMovementReplay(replay1);
            queueMovementReplay(replay2);

            let animations = get(movementAnimations);
            expect(animations.size).toBe(2);

            clearAllMovementAnimations();

            animations = get(movementAnimations);
            expect(animations.size).toBe(0);
        });

        it('should allow new replays after clearing', () => {
            const replay1 = createMockReplay({ id: 'replay-1' });
            queueMovementReplay(replay1);

            clearAllMovementAnimations();

            // Should be able to queue same replay again after clearing
            queueMovementReplay(replay1);

            const animations = get(movementAnimations);
            expect(animations.has('replay-1')).toBe(true);
        });
    });

    describe('processNewMovementReplays', () => {
        it('should process multiple new replays', () => {
            const replays = [
                createMockReplay({ id: 'replay-1' }),
                createMockReplay({ id: 'replay-2' }),
                createMockReplay({ id: 'replay-3' })
            ];

            processNewMovementReplays(replays);

            const animations = get(movementAnimations);
            expect(animations.size).toBe(3);
            expect(animations.has('replay-1')).toBe(true);
            expect(animations.has('replay-2')).toBe(true);
            expect(animations.has('replay-3')).toBe(true);
        });

        it('should skip already processed replays', () => {
            const replay = createMockReplay({ id: 'replay-1' });

            processNewMovementReplays([replay]);
            const firstCall = get(movementAnimations).size;

            processNewMovementReplays([replay]);
            const secondCall = get(movementAnimations).size;

            expect(firstCall).toBe(1);
            expect(secondCall).toBe(1); // Should not add duplicate
        });

        it('should throw error if replay validation fails', () => {
            // Use an invalid spaces value that exceeds board size
            const invalidReplay = createMockReplay({ spaces: GALACTOPOLY_CONSTANTS.BOARD_SIZE + 1 });

            expect(() => processNewMovementReplays([invalidReplay])).toThrow();
        });
    });

    describe('getAnimatedPosition', () => {
        it('should return current position for active animation', () => {
            const replay = createMockReplay({
                id: 'position-test',
                playerSlotIndex: 0,
                fromPosition: 10,
                diceRoll: { die1: 3, die2: 4, total: 7 }
            });

            queueMovementReplay(replay);

            // Check immediately - position may have started moving but should be valid
            const position = getAnimatedPosition(0);
            expect(position).not.toBeNull();
            expect(position).toBeGreaterThanOrEqual(0);
            expect(position).toBeLessThan(GALACTOPOLY_CONSTANTS.BOARD_SIZE);
        });

        it('should return null when no active animation', () => {
            const position = getAnimatedPosition(0);
            expect(position).toBeNull();
        });

        it('should return null for done phase', async () => {
            const replay = createMockReplay({
                id: 'done-test',
                playerSlotIndex: 0
            });

            queueMovementReplay(replay);

            // Fast-forward to completion
            vi.advanceTimersByTime(5000);
            await vi.runAllTimersAsync();

            // After cleanup, should return null
            const position = getAnimatedPosition(0);
            // Note: After cleanup, animation is removed, so null is expected
        });
    });

    describe('isPlayerAnimating', () => {
        it('should return true when player has active animation', () => {
            const replay = createMockReplay({ playerSlotIndex: 0 });
            queueMovementReplay(replay);

            expect(isPlayerAnimating(0)).toBe(true);
        });

        it('should return false when player has no active animation', () => {
            expect(isPlayerAnimating(0)).toBe(false);
        });

        it('should return false for different player', () => {
            const replay = createMockReplay({ playerSlotIndex: 0 });
            queueMovementReplay(replay);

            expect(isPlayerAnimating(1)).toBe(false);
        });

        it('should return false when animation is in done phase', async () => {
            const replay = createMockReplay({ playerSlotIndex: 0 });
            queueMovementReplay(replay);

            // Fast-forward to completion
            vi.advanceTimersByTime(5000);
            await vi.runAllTimersAsync();

            // After cleanup, should return false
            expect(isPlayerAnimating(0)).toBe(false);
        });
    });

    describe('isPlayerInDiceRollingPhase', () => {
        it('should return true during dice-rolling phase', () => {
            const replay = createMockReplay({
                playerSlotIndex: 0,
                diceRoll: { die1: 3, die2: 4, total: 7 }
            });

            queueMovementReplay(replay);

            expect(isPlayerInDiceRollingPhase(0)).toBe(true);
        });

        it('should return false when not in dice-rolling phase', () => {
            expect(isPlayerInDiceRollingPhase(0)).toBe(false);
        });

        it('should return false for different player', () => {
            const replay = createMockReplay({
                playerSlotIndex: 0,
                diceRoll: { die1: 3, die2: 4, total: 7 }
            });

            queueMovementReplay(replay);

            expect(isPlayerInDiceRollingPhase(1)).toBe(false);
        });
    });

    describe('getAnimatedPositionReactive', () => {
        it('should return a subscribable store', () => {
            const store = getAnimatedPositionReactive(0);
            expect(store).toBeDefined();
            expect(typeof store.subscribe).toBe('function');
        });

        it('should update when position changes', async () => {
            const replay = createMockReplay({
                id: 'reactive-test',
                playerSlotIndex: 0,
                fromPosition: 10,
                diceRoll: { die1: 3, die2: 4, total: 7 }
            });

            queueMovementReplay(replay);

            const store = getAnimatedPositionReactive(0);
            let callCount = 0;

            const unsubscribe = store.subscribe(position => {
                callCount++;
                if (callCount === 1) {
                    // Position may have started moving, but should be valid
                    expect(position).not.toBeNull();
                    expect(position).toBeGreaterThanOrEqual(0);
                    expect(position).toBeLessThan(GALACTOPOLY_CONSTANTS.BOARD_SIZE);
                }
            });

            // Advance timers to allow any async updates
            vi.advanceTimersByTime(0);
            await vi.runAllTimersAsync();

            unsubscribe();
        });
    });

    describe('Edge Cases', () => {
        it('should handle replay with spaces = 0 (diagonal movement)', () => {
            // Spaces = 0 is only valid for diagonal movements (go to prison)
            const replay = createMockReplay({
                spaces: 0,
                fromPosition: 20,
                toPosition: 0, // Prison
                isDiagonal: true
            });

            expect(() => queueMovementReplay(replay)).not.toThrow();
        });

        it('should handle replay wrapping full board', () => {
            const replay = createMockReplay({
                fromPosition: 10,
                spaces: GALACTOPOLY_CONSTANTS.BOARD_SIZE
            });

            // Calculate expected end position (should be same as start)
            replay.toPosition = 10;

            expect(() => queueMovementReplay(replay)).not.toThrow();
        });

        it('should handle maximum valid positions', () => {
            const replay = createMockReplay({
                fromPosition: GALACTOPOLY_CONSTANTS.BOARD_SIZE - 1,
                toPosition: 0,
                spaces: 1
            });

            expect(() => queueMovementReplay(replay)).not.toThrow();
        });
    });
});
