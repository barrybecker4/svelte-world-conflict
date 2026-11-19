import { describe, it, expect, vi, beforeEach } from 'vitest';
import { clearError, handleApiCall, handleGameStateApiCall } from '../utils/apiHelpers';
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import { processNewMovementReplays } from '#lib/client/stores/movementAnimationStore.js';

vi.mock('#lib/client/stores/movementAnimationStore.js', () => ({
    processNewMovementReplays: vi.fn()
}));

describe('apiHelpers', () => {
    describe('clearError', () => {
        it('calls onError with empty string', () => {
            const onError = vi.fn();
            clearError(onError);
            expect(onError).toHaveBeenCalledWith('');
        });
    });

    describe('handleApiCall', () => {
        it('clears error and returns result on success', async () => {
            const onError = vi.fn();
            const result = { foo: 'bar' };
            const call = vi.fn().mockResolvedValue(result);

            const out = await handleApiCall(call, onError, 'Failed');

            expect(onError).toHaveBeenCalledWith('');
            expect(call).toHaveBeenCalled();
            expect(out).toBe(result);
        });

        it('calls onError with error message and returns null on throw', async () => {
            const onError = vi.fn();
            const call = vi.fn().mockRejectedValue(new Error('Network error'));

            const out = await handleApiCall(call, onError, 'Default message');

            expect(onError).toHaveBeenCalledWith('Network error');
            expect(out).toBeNull();
        });

        it('uses default error message when thrown value is not Error', async () => {
            const onError = vi.fn();
            const call = vi.fn().mockRejectedValue('string error');

            await handleApiCall(call, onError, 'Default message');

            expect(onError).toHaveBeenCalledWith('Default message');
        });
    });

    describe('handleGameStateApiCall', () => {
        beforeEach(() => {
            vi.mocked(processNewMovementReplays).mockClear();
        });

        it('calls onGameStateUpdate with result.gameState on success', async () => {
            const onError = vi.fn();
            const onGameStateUpdate = vi.fn();
            const gameState = { gameId: 'g1', status: 'active' } as unknown as GalactopolyGameStateData;
            const result = { gameState };
            const call = vi.fn().mockResolvedValue(result);

            const out = await handleGameStateApiCall(call, onError, onGameStateUpdate, 'Failed');

            expect(onGameStateUpdate).toHaveBeenCalledWith(gameState);
            expect(out).toBe(result);
        });

        it('does not call onGameStateUpdate when result has no gameState', async () => {
            const onError = vi.fn();
            const onGameStateUpdate = vi.fn();
            const result = { other: 'data' };
            const call = vi.fn().mockResolvedValue(result);

            await handleGameStateApiCall(call, onError, onGameStateUpdate, 'Failed');

            expect(onGameStateUpdate).not.toHaveBeenCalled();
        });

        it('queues presentation movement replays before updating game state', async () => {
            const onError = vi.fn();
            const onGameStateUpdate = vi.fn();
            const gameState = { gameId: 'g1', status: 'active' } as unknown as GalactopolyGameStateData;
            const movementReplays = [
                {
                    id: 'replay-1',
                    playerSlotIndex: 0,
                    fromPosition: 0,
                    toPosition: 5,
                    spaces: 5,
                    isDiagonal: false,
                    timestamp: 1
                }
            ];
            const call = vi.fn().mockResolvedValue({ gameState, movementReplays });

            await handleGameStateApiCall(call, onError, onGameStateUpdate, 'Failed');

            expect(processNewMovementReplays).toHaveBeenCalledWith(movementReplays);
            expect(onGameStateUpdate).toHaveBeenCalledWith(gameState);
        });

        it('calls onError and returns null when call throws', async () => {
            const onError = vi.fn();
            const onGameStateUpdate = vi.fn();
            const call = vi.fn().mockRejectedValue(new Error('API failed'));

            const out = await handleGameStateApiCall(call, onError, onGameStateUpdate, 'Failed');

            expect(onError).toHaveBeenCalledWith('API failed');
            expect(onGameStateUpdate).not.toHaveBeenCalled();
            expect(out).toBeNull();
        });
    });
});
