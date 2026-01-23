/**
 * API endpoint for leaving a game (from waiting room)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, type GameRecord } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { logger } from 'multiplayer-framework/shared';
import type { PlayerRecord } from '$lib/game/entities/gameTypes';

interface QuitGameRequest {
    playerId: string;
    reason?: 'RESIGN' | 'DISCONNECT' | 'TIMEOUT';
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const { gameId } = params;
        const body = (await request.json()) as QuitGameRequest;
        const { playerId } = body;

        if (!gameId || !gameId.startsWith('its-')) {
            return json({ error: `Invalid game ID format: ${gameId}` }, { status: 400 });
        }

        if (!playerId) {
            return json({ error: 'Player ID is required' }, { status: 400 });
        }

        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);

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
            await storage.deleteGame(gameId);
            logger.info(`Deleted pending game ${gameId} - all humans left`);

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
            logger.info(`Player ${player.name} left pending game ${gameId}`);

            // Notify clients via WebSocket - send playerLeft with full game data
            await WebSocketNotifications.playerLeft(gameId, playerId, updatedGame);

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
