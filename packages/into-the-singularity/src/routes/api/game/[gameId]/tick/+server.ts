/**
 * Process a game tick (for testing or manual triggering)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '$lib/server/api-utils';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { processGameTick } from '$lib/server/game/GameLoopService';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const gameId = params.gameId;
        if (!gameId) {
            return json({ error: 'Game ID required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform);
        const stateChanged = await processGameTick(gameId, storage);

        // Fetch latest state so clients can update UI even if WebSocket notifications aren't working
        const updatedGame = await storage.getGame(gameId);
        const updatedState = updatedGame?.gameState;

        return json({
            success: true,
            stateChanged,
            currentDate: updatedState?.currentDate instanceof Date
                ? updatedState.currentDate.toISOString()
                : updatedState?.currentDate,
            gameState: updatedState ? serializeGameStateForResponse(updatedState) : undefined,
            message: stateChanged ? 'Tick processed, state updated' : 'Tick processed, no changes'
        });
    } catch (error) {
        return handleApiError(error, 'processing game tick', { gameId: params.gameId, platform });
    }
};

/**
 * Serialize game state for JSON response
 */
function serializeGameStateForResponse(gameState: any): any {
    return {
        ...gameState,
        companies: Object.fromEntries(gameState.companies),
        proposals: Object.fromEntries(gameState.proposals || new Map()),
        currentDate: gameState.currentDate instanceof Date
            ? gameState.currentDate.toISOString()
            : gameState.currentDate,
        timeControl: {
            baseRate: gameState.timeControl.baseRate,
            playerVotes: Object.fromEntries(gameState.timeControl.playerVotes || new Map()),
            actualRate: gameState.timeControl.calculateActualRate()
        }
    };
}
