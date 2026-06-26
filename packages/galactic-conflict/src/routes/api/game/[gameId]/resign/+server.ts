/**
 * API endpoint for a player to resign from the game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, loadActiveGame, persistAndBroadcastAction } from '$lib/server/api-utils';
import { logger } from 'multiplayer-framework/shared';
import type { GalacticConflictAction } from '$lib/game/actions/types';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId?: number };
        const { playerId } = body;

        if (playerId === undefined) {
            return json({ error: 'Player ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform!);

        try {
            const { gameRecord, gameState, expectedLastUpdateAt } = await loadActiveGame(gameStorage, gameId);
            const stateData = gameState.toJSON();
            const player = gameState.getPlayer(playerId);

            const action: GalacticConflictAction = {
                type: 'resign',
                slotIndex: playerId
            };

            await persistAndBroadcastAction(
                gameId,
                gameRecord,
                stateData,
                action,
                gameStorage,
                expectedLastUpdateAt
            );

            logger.debug(`Player ${player?.name} (slot ${playerId}) resigned from game ${gameId}`);

            return json({
                success: true,
                message: `${player?.name ?? 'Player'} has resigned from the game`,
                gameEnded: stateData.status === 'COMPLETED'
            });
        } catch (error) {
            if (error instanceof Error) {
                if (error.message === 'Game not found') {
                    return json({ error: 'Game not found' }, { status: 404 });
                }
                if (error.message === 'Game is not active') {
                    return json({ error: 'Game is not active' }, { status: 400 });
                }
            }
            throw error;
        }
    } catch (error) {
        return handleApiError(error, 'resigning from game', { platform });
    }
};
