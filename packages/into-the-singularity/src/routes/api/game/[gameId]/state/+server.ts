/**
 * API route for getting game state
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { logger } from 'multiplayer-framework/shared';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const { gameId } = params;
        const storage = GameStorage.create(platform);
        const game = await storage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (!game.gameState) {
            return json({ error: 'Game state not initialized' }, { status: 500 });
        }

        return json({
            gameId,
            status: game.status,
            gameState: serializeGameStateForResponse(game.gameState),
            players: game.players
        });
    } catch (error) {
        return handleApiError(error, 'getting game state', { gameId: params.gameId, platform });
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

