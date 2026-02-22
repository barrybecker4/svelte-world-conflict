/**
 * API endpoint for leaving a game (from waiting room)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { handleApiError, requirePlatform, validateGameId } from '$lib/server/api-utils';
import { logger } from 'multiplayer-framework/shared';
import type { GameRecord, PlayerRecord } from '$lib/game/types';

interface QuitGameRequest {
    playerId: string;
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const { gameId } = params;
        const body = (await request.json()) as QuitGameRequest;
        const { playerId } = body;

        const validGameId = validateGameId(gameId);
        if (!validGameId) {
            return json({ error: `Invalid game ID format: ${gameId}` }, { status: 400 });
        }

        if (!playerId) {
            return json({ error: 'Player ID is required' }, { status: 400 });
        }

        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(validGameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Can only leave pending games' }, { status: 400 });
        }

        const player = game.players.find((p: PlayerRecord) => p.playerId === playerId);

        if (!player) {
            return json({ error: 'Player not found in this game' }, { status: 404 });
        }

        const remainingHumans = game.players.filter((p: PlayerRecord) => !p.isAI && p.playerId !== playerId).length;

        // If all humans leave a pending game, delete it (counts as abandoned).
        if (remainingHumans === 0) {
            await storage.deleteGame(validGameId);
            logger.info(`Deleted pending game ${validGameId} - all humans left`);

            return json({
                success: true,
                message: 'Game deleted - all players left',
                gameDeleted: true
            });
        } else {
            // Remove this player from the game
            const updatedPlayers = game.players.filter((p: PlayerRecord) => p.playerId !== playerId);
            const updatedGame = {
                ...game,
                players: updatedPlayers,
                lastUpdateAt: Date.now()
            };

            await storage.saveGame(updatedGame);
            logger.info(`Player ${player.name} left pending game ${validGameId}`);

            await WebSocketNotifications.playerLeft(validGameId, playerId, updatedGame);

            return json({
                success: true,
                message: `${player.name} left the game`,
                game: updatedGame
            });
        }
    } catch (error) {
        return handleApiError(error, 'quitting game', { gameId: params.gameId, platform });
    }
};
