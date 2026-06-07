/**
 * API endpoint for leaving a game (from waiting room)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, type GameRecord } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';
import type { Player } from '$lib/game/entities/gameTypes';

interface QuitGameRequest {
    playerId: string;
    reason?: 'RESIGN' | 'DISCONNECT' | 'TIMEOUT';
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as QuitGameRequest;
        const { playerId } = body;

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        if (!playerId) {
            return json({ error: 'Player ID is required' }, { status: 400 });
        }

        if (!platform?.env?.GALACTOPOLY_KV) {
            return json(
                {
                    error: 'GALACTOPOLY_KV is not available. In local dev, run `npm run dev:wrangler` from packages/galactopoly.'
                },
                { status: 500 }
            );
        }

        const gameStorage = GameStorage.create(platform);
        const game = await gameStorage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Can only leave pending games. Use bankrupt for active games.' }, { status: 400 });
        }

        const playerSlotIndex = parseInt(playerId);
        const player = game.players.find((p: Player) => p.slotIndex === playerSlotIndex);

        if (!player) {
            return json({ error: 'Player not found in this game' }, { status: 404 });
        }

        if (game.players.length === 1) {
            // Last player leaving, delete the game
            await gameStorage.deleteGame(gameId);
            logger.info(`Deleted pending game ${gameId} - last player left`);

            await WebSocketNotifications.lobbyGameRemoved(gameId);

            return json({
                success: true,
                message: 'Game deleted - you were the last player',
                gameDeleted: true
            });
        } else {
            // Remove this player from the game
            const updatedPlayers = game.players.filter((p: Player) => p.slotIndex !== playerSlotIndex);
            const updatedGame = {
                ...game,
                players: updatedPlayers,
                lastUpdateAt: Date.now()
            };

            await gameStorage.saveGame(updatedGame);
            logger.info(`Player ${player.name} left pending game ${gameId}`);

            // Notify clients via WebSocket - send playerLeft with full game data
            await WebSocketNotifications.notifyPlayerLeft(gameId, playerId, updatedGame);
            await WebSocketNotifications.lobbyGameUpdated(updatedGame);

            return json({
                success: true,
                message: `${player.name} left the game`,
                game: updatedGame
            });
        }
    } catch (error) {
        logger.error('Error processing quit:', error);
        return json({ error: error instanceof Error ? error.message : 'Failed to process quit' }, { status: 500 });
    }
};
