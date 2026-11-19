/**
 * API endpoint for leaving a game (from waiting room)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { logger } from 'multiplayer-framework/shared';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { requirePlatform } from 'multiplayer-framework/server';

interface QuitGameRequest {
    playerId: string;
    reason?: 'RESIGN' | 'DISCONNECT' | 'TIMEOUT';
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as QuitGameRequest;
        const { playerId, reason = 'RESIGN' } = body;

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        if (!playerId) {
            return json({ error: 'Player ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(requirePlatform(platform));
        const game = await gameStorage.loadGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const playerSlotIndex = parseInt(playerId);
        const player = game.players.find((p: Player) => p.slotIndex === playerSlotIndex);

        if (!player) {
            return json({ error: 'Player not found in this game' }, { status: 404 });
        }

        // Handle different scenarios
        if (game.status === 'PENDING') {
            return await quitFromPendingGame(gameId, game, playerSlotIndex, player, playerId, gameStorage);
        } else {
            // For active games, use the resign endpoint
            return json(
                {
                    error: 'Use /resign endpoint for active games',
                    redirect: `/api/game/${gameId}/resign`
                },
                { status: 400 }
            );
        }
    } catch (error) {
        return handleApiError(error, 'quitting game', { platform });
    }
};

async function quitFromPendingGame(
    gameId: string,
    game: GameRecord,
    playerSlotIndex: number,
    player: Player,
    playerId: string,
    gameStorage: GameStorage
) {
    if (game.players.length === 1) {
        // Last player leaving, delete the game
        await gameStorage.deleteGame(gameId);
        logger.info(`Deleted pending game ${gameId} - last player left`);

        try {
            await WebSocketNotifications.lobbyGameRemoved(gameId);
        } catch (err) {
            logger.warn('Failed to notify lobby of game removal via WebSocket:', err);
        }

        return json({
            success: true,
            message: 'Game deleted - you were the last player',
            gameDeleted: true
        });
    } else {
        // Remove this player from the game using the proper function that resets slot type
        const success = await gameStorage.removePlayerFromGame(gameId, playerSlotIndex);

        if (!success) {
            return json({ error: 'Failed to remove player from game' }, { status: 500 });
        }

        // Reload the game to get the updated state with slot reset
        const updatedGame = await gameStorage.loadGame(gameId);

        if (!updatedGame) {
            return json({ error: 'Game not found after removing player' }, { status: 404 });
        }

        logger.info(`Player ${player.name} left pending game ${gameId}`);

        // Notify clients via WebSocket - send playerLeft with full game data so waiting rooms can update
        await WebSocketNotifications.playerLeft(gameId, playerId, updatedGame);

        // Notify lobby clients that the game was updated (player left, slot is now open)
        try {
            await WebSocketNotifications.lobbyGameUpdated(updatedGame);
        } catch (err) {
            // Log error but don't block response - player leave succeeded
            logger.warn('Failed to notify lobby of game update via WebSocket:', err);
        }

        return json({
            success: true,
            message: `${player.name} left the game`,
            game: updatedGame
        });
    }
}
