/**
 * Shared utility functions for API calls and error handling in composables
 */
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import type { GalactopolyGameStateData, MovementReplay } from '#lib/game/entities/gameTypes.js';
import { queueApiMovementReplays } from '#lib/client/utils/gameStateUtils.js';

/**
 * Create a GameApiClient instance for the given game
 */
export function createApiClient(gameId: string): GameApiClient {
    return new GameApiClient(gameId);
}

/**
 * Clear error state
 */
export function clearError(onError: (error: string) => void): void {
    onError('');
}

/**
 * Handle an API call with consistent error handling
 * @param call - The async function to execute
 * @param onError - Error callback function
 * @param errorMessage - Default error message if call fails
 * @returns The result of the API call, or null if it failed
 */
export async function handleApiCall<T>(
    call: () => Promise<T>,
    onError: (error: string) => void,
    errorMessage: string
): Promise<T | null> {
    try {
        clearError(onError);
        return await call();
    } catch (err) {
        onError(err instanceof Error ? err.message : errorMessage);
        return null;
    }
}

/**
 * Handle an API call that returns a game state update
 * @param call - The async function to execute
 * @param onError - Error callback function
 * @param onGameStateUpdate - Callback for successful game state updates
 * @param errorMessage - Default error message if call fails
 * @returns The result of the API call, or null if it failed
 */
export async function handleGameStateApiCall<
    T extends { gameState?: GalactopolyGameStateData; movementReplays?: MovementReplay[] }
>(
    call: () => Promise<T>,
    onError: (error: string) => void,
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void,
    errorMessage: string
): Promise<T | null> {
    const result = await handleApiCall(call, onError, errorMessage);
    if (result) {
        await queueApiMovementReplays(result.movementReplays, result.gameState);
        if (result.gameState) {
            onGameStateUpdate(result.gameState);
        }
    }
    return result;
}
