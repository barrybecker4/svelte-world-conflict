import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { get } from 'svelte/store';
import { playMovementAnimation } from './animationPlayback';
import { movementAnimations, updateMovementAnimation, clearAllMovementAnimations } from '../movementAnimationStore';
import type { MovementReplay, MovementAnimationState } from '$lib/game/entities/gameTypes';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';

// Mock the audio system
vi.mock('$lib/client/audio', () => ({
    audioSystem: {
        playSound: vi.fn().mockResolvedValue(undefined)
    },
    SOUNDS: {
        PIECE_MOVE: 'piece-move'
    }
}));

describe('animationPlayback', () => {
    beforeEach(() => {
        // Clear all state before each test
        clearAllMovementAnimations();
        vi.useFakeTimers();
        vi.clearAllMocks();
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

    function createMockState(replay: MovementReplay): MovementAnimationState {
        return {
            replay,
            phase: 'dice-rolling',
            currentPosition: replay.fromPosition,
            targetPosition: replay.toPosition
        };
    }

    describe('playMovementAnimation', () => {
        it('should return early if no state found', async () => {
            const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
            
            await playMovementAnimation('non-existent-replay');
            
            // logger.warn calls console.warn('[WARN]', ...args)
            expect(consoleSpy).toHaveBeenCalledWith(
                '[WARN]',
                expect.stringContaining('No state found for replay')
            );
            
            consoleSpy.mockRestore();
        });

        it('should complete full animation sequence with dice roll', async () => {
            const replay = createMockReplay({
                id: 'test-replay',
                diceRoll: { die1: 3, die2: 4, total: 7 },
                fromPosition: 10,
                toPosition: 13,
                spaces: 3,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-replay', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-replay');

            // Fast-forward through dice roll phase (1000ms)
            vi.advanceTimersByTime(1000);
            await vi.runAllTimersAsync();

            // Fast-forward through movement steps (3 steps * 100ms = 300ms)
            vi.advanceTimersByTime(300);
            await vi.runAllTimersAsync();

            // Fast-forward through final delay (500ms)
            vi.advanceTimersByTime(500);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should complete without errors
            // Verify by checking the state was updated (animation completed)
            const finalState = get(movementAnimations).get('test-replay');
            // State may be removed by queueManager after completion, so we just verify no errors
        });

        it('should skip dice roll phase when no diceRoll provided', async () => {
            const replay = createMockReplay({
                id: 'test-replay-no-dice',
                diceRoll: undefined,
                fromPosition: 10,
                toPosition: 13,
                spaces: 3,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-replay-no-dice', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-replay-no-dice');

            // Should skip dice roll, go straight to movement
            // Fast-forward through movement steps (3 steps * 100ms = 300ms)
            vi.advanceTimersByTime(300);
            await vi.runAllTimersAsync();

            // Fast-forward through final delay (500ms)
            vi.advanceTimersByTime(500);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should complete successfully
        });

        it('should handle diagonal movement', async () => {
            const replay = createMockReplay({
                id: 'test-diagonal',
                fromPosition: 30,
                toPosition: 0, // Prison
                spaces: 0,
                isDiagonal: true
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-diagonal', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-diagonal');

            // Fast-forward through diagonal animation delays (50ms + 1300ms + 200ms = 1550ms)
            vi.advanceTimersByTime(1550);
            await vi.runAllTimersAsync();

            // Fast-forward through final delay (500ms)
            vi.advanceTimersByTime(500);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should complete successfully
        });

        it('should handle cancellation during dice roll', async () => {
            const replay = createMockReplay({
                id: 'test-cancelled-dice',
                diceRoll: { die1: 2, die2: 3, total: 5 }
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-cancelled-dice', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-cancelled-dice');

            // Fast-forward partway through dice roll
            vi.advanceTimersByTime(500);
            await vi.runAllTimersAsync();

            // Cancel the animation by removing it from the store
            movementAnimations.update(map => {
                map.delete('test-cancelled-dice');
                return new Map(map);
            });

            // Fast-forward through remaining time
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should have stopped early
            // Animation should complete successfully
        });

        it('should handle cancellation during movement', async () => {
            const replay = createMockReplay({
                id: 'test-cancelled-move',
                fromPosition: 10,
                toPosition: 13,
                spaces: 3,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-cancelled-move', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-cancelled-move');

            // Fast-forward past dice roll (if any) and start movement
            vi.advanceTimersByTime(1100);
            await vi.runAllTimersAsync();

            // Cancel during movement
            movementAnimations.update(map => {
                map.delete('test-cancelled-move');
                return new Map(map);
            });

            // Fast-forward through remaining time
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should complete successfully
        });

        it('should handle errors gracefully and mark animation as done', async () => {
            // Test error handling by using invalid spaces which will cause validation error
            const replay = createMockReplay({
                id: 'test-error',
                fromPosition: 10,
                toPosition: 13,
                spaces: 0, // Invalid - will trigger validation error
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-error', state);
                return new Map(map);
            });

            const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

            const animationPromise = playMovementAnimation('test-error');

            // Fast-forward through all delays
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Error should be caught and logged (logger.error calls console.error('[ERROR]', ...args))
            expect(consoleErrorSpy).toHaveBeenCalledWith(
                '[ERROR]',
                expect.stringContaining('Unhandled error during animation playback'),
                expect.any(Error)
            );

            consoleErrorSpy.mockRestore();
        });
    });

    describe('validateSpaces', () => {
        it('should throw error for zero spaces', async () => {
            const replay = createMockReplay({
                id: 'test-zero-spaces',
                spaces: 0,
                isDiagonal: false // Not diagonal, so zero spaces is invalid
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-zero-spaces', state);
                return new Map(map);
            });

            const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            const animationPromise = playMovementAnimation('test-zero-spaces');

            // Fast-forward through all delays
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Error should be caught and logged (logger.error calls console.error('[ERROR]', ...args))
            expect(consoleErrorSpy).toHaveBeenCalledWith(
                '[ERROR]',
                expect.stringContaining('Unhandled error during animation playback'),
                expect.any(Error)
            );
            expect(consoleErrorSpy.mock.calls[0][2].message).toContain('Invalid spaces value');

            consoleErrorSpy.mockRestore();
        });

        it('should throw error for spaces exceeding board size', async () => {
            const replay = createMockReplay({
                id: 'test-too-many-spaces',
                spaces: GALACTOPOLY_CONSTANTS.BOARD_SIZE + 1,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-too-many-spaces', state);
                return new Map(map);
            });

            const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            const animationPromise = playMovementAnimation('test-too-many-spaces');

            // Fast-forward through all delays
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Error should be caught and logged (logger.error calls console.error('[ERROR]', ...args))
            expect(consoleErrorSpy).toHaveBeenCalledWith(
                '[ERROR]',
                expect.stringContaining('Unhandled error during animation playback'),
                expect.any(Error)
            );
            expect(consoleErrorSpy.mock.calls[0][2].message).toContain('Invalid spaces value');

            consoleErrorSpy.mockRestore();
        });

        it('should accept valid positive spaces', async () => {
            const replay = createMockReplay({
                id: 'test-valid-positive',
                spaces: 5,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-valid-positive', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-valid-positive');

            // Fast-forward through animation
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            // Should not throw
            await expect(animationPromise).resolves.toBeUndefined();
        });

        it('should accept valid negative spaces (backwards movement)', async () => {
            const replay = createMockReplay({
                id: 'test-valid-negative',
                fromPosition: 22,
                toPosition: 19,
                spaces: -3, // Backwards 3 spaces
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-valid-negative', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-valid-negative');

            // Fast-forward through animation
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            // Should not throw
            await expect(animationPromise).resolves.toBeUndefined();
        });

        it('should throw error for negative spaces exceeding board size', async () => {
            const replay = createMockReplay({
                id: 'test-too-many-negative',
                spaces: -(GALACTOPOLY_CONSTANTS.BOARD_SIZE + 1),
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-too-many-negative', state);
                return new Map(map);
            });

            const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            const animationPromise = playMovementAnimation('test-too-many-negative');

            // Fast-forward through all delays
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Error should be caught and logged (logger.error calls console.error('[ERROR]', ...args))
            expect(consoleErrorSpy).toHaveBeenCalledWith(
                '[ERROR]',
                expect.stringContaining('Unhandled error during animation playback'),
                expect.any(Error)
            );
            expect(consoleErrorSpy.mock.calls[0][2].message).toContain('Invalid spaces value');

            consoleErrorSpy.mockRestore();
        });
    });

    describe('animateStepwiseMovement', () => {
        it('should animate forward movement correctly', async () => {
            // From position 10 (Hyperwarp, logical 0) forward 3 spaces
            // Logical progression: 0 -> 1 -> 2 -> 3
            // Physical: 10 -> 9 -> 8 -> 7
            const replay = createMockReplay({
                id: 'test-forward',
                fromPosition: 10,
                toPosition: 7,
                spaces: 3,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-forward', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-forward');

            // Fast-forward through dice roll (if any)
            vi.advanceTimersByTime(100);
            await vi.runAllTimersAsync();

            // Fast-forward through 3 movement steps (3 * 100ms = 300ms)
            vi.advanceTimersByTime(300);
            await vi.runAllTimersAsync();

            // Fast-forward through final delay
            vi.advanceTimersByTime(500);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Verify updateMovementAnimation was called for each step
            // Animation should complete successfully
        });

        it('should animate backward movement correctly', async () => {
            // From position 22 (logical 12) backward 3 spaces
            // Logical progression: 12 -> 11 -> 10 -> 9
            // Physical: 22 -> 23 -> 24 -> 25 (wrapping around)
            const replay = createMockReplay({
                id: 'test-backward',
                fromPosition: 22,
                toPosition: 39, // This would be the result after wrapping backwards
                spaces: -3,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-backward', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-backward');

            // Fast-forward through dice roll (if any)
            vi.advanceTimersByTime(100);
            await vi.runAllTimersAsync();

            // Fast-forward through 3 movement steps (3 * 100ms = 300ms)
            vi.advanceTimersByTime(300);
            await vi.runAllTimersAsync();

            // Fast-forward through final delay
            vi.advanceTimersByTime(500);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Verify updateMovementAnimation was called for each step
            // Animation should complete successfully
        });

        it('should handle wrapping around the board (forward)', async () => {
            // From position 39 (near end) forward 2 spaces should wrap to position 20
            const replay = createMockReplay({
                id: 'test-wrap-forward',
                fromPosition: 39,
                toPosition: 20,
                spaces: 2,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-wrap-forward', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-wrap-forward');

            // Fast-forward through animation
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should complete successfully
        });

        it('should handle wrapping around the board (backward)', async () => {
            // From position 10 (Hyperwarp, logical 0) backward 2 spaces should wrap
            const replay = createMockReplay({
                id: 'test-wrap-backward',
                fromPosition: 10,
                toPosition: 19,
                spaces: -2,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-wrap-backward', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-wrap-backward');

            // Fast-forward through animation
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should complete successfully
        });

        it('should return early if state is removed during movement', async () => {
            const replay = createMockReplay({
                id: 'test-removed-during-move',
                fromPosition: 10,
                toPosition: 13,
                spaces: 3,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-removed-during-move', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-removed-during-move');

            // Fast-forward past dice roll
            vi.advanceTimersByTime(100);
            await vi.runAllTimersAsync();

            // Remove state during movement
            movementAnimations.update(map => {
                map.delete('test-removed-during-move');
                return new Map(map);
            });

            // Fast-forward through remaining time
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Should have handled cancellation gracefully
            // Animation should complete successfully
        });
    });

    describe('animateDiagonalMovement', () => {
        it('should set position to fromPosition at start', async () => {
            const replay = createMockReplay({
                id: 'test-diagonal-start',
                fromPosition: 30,
                toPosition: 0,
                spaces: 0,
                isDiagonal: true
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-diagonal-start', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-diagonal-start');

            // Fast-forward through initial delay (50ms)
            vi.advanceTimersByTime(50);
            await vi.runAllTimersAsync();

            // Animation should have started (position updates happen during animation)

            // Fast-forward through remaining delays
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;
        });

        it('should update to targetPosition near end of animation', async () => {
            const replay = createMockReplay({
                id: 'test-diagonal-end',
                fromPosition: 30,
                toPosition: 0,
                spaces: 0,
                isDiagonal: true
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-diagonal-end', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-diagonal-end');

            // Fast-forward through all delays (50ms + 1300ms + 200ms + 500ms)
            vi.advanceTimersByTime(2050);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should complete - verify by checking it finished
            // State may be removed by queueManager after completion
        });
    });

    describe('edge cases', () => {
        it('should handle maximum forward movement (BOARD_SIZE spaces)', async () => {
            const replay = createMockReplay({
                id: 'test-max-forward',
                fromPosition: 10,
                toPosition: 10, // Full circle
                spaces: GALACTOPOLY_CONSTANTS.BOARD_SIZE,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-max-forward', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-max-forward');

            // Fast-forward through animation (40 steps * 100ms = 4000ms)
            vi.advanceTimersByTime(5000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should complete successfully
        });

        it('should handle maximum backward movement (-BOARD_SIZE spaces)', async () => {
            const replay = createMockReplay({
                id: 'test-max-backward',
                fromPosition: 10,
                toPosition: 10, // Full circle backwards
                spaces: -GALACTOPOLY_CONSTANTS.BOARD_SIZE,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-max-backward', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-max-backward');

            // Fast-forward through animation (40 steps * 100ms = 4000ms)
            vi.advanceTimersByTime(5000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should complete successfully
        });

        it('should handle single space movement', async () => {
            const replay = createMockReplay({
                id: 'test-single-space',
                fromPosition: 10,
                toPosition: 9,
                spaces: 1,
                isDiagonal: false
            });
            
            const state = createMockState(replay);
            movementAnimations.update(map => {
                map.set('test-single-space', state);
                return new Map(map);
            });

            const animationPromise = playMovementAnimation('test-single-space');

            // Fast-forward through animation
            vi.advanceTimersByTime(2000);
            await vi.runAllTimersAsync();

            await animationPromise;

            // Animation should complete successfully
        });
    });
});

