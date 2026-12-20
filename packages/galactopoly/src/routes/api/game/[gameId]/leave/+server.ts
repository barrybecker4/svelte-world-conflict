/**
 * API endpoint for leaving a game (from waiting room)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { logger } from 'multiplayer-framework/shared';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { findPendingSlot } from '#lib/server/pendingSlotUtils.js';
import { VersionConflictError } from '#lib/server/storage/GameStateStoreClient.js';

interface QuitGameRequest {
    playerId?: string;
    slotIndex?: number;
    playerName?: string;
    reason?: 'RESIGN' | 'DISCONNECT' | 'TIMEOUT';
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as QuitGameRequest;
        const playerId = body.slotIndex === undefined ? body.playerId : String(body.slotIndex);

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        if (!playerId || !/^\d+$/.test(playerId) || (body.slotIndex !== undefined && !Number.isInteger(body.slotIndex))) {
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

        if (!player || player.isAI) {
            return json({ error: 'Player not found in this game' }, { status: 404 });
        }
        if (body.playerName !== undefined && body.playerName.trim() !== player.name) {
            return json({ error: 'Seat no longer belongs to this player' }, { status: 409 });
        }
        const expected = game.lastUpdateAt;
        game.players = game.players.filter(p => p.slotIndex !== playerSlotIndex);
        const slot = findPendingSlot(game.pendingConfiguration?.playerSlots ?? [], playerSlotIndex);
        if (slot) {
            slot.type = 'Open';
            delete slot.name;
            delete slot.customName;
        }
        const hostSlotIndex = game.players.find(p => !p.isAI)?.slotIndex;
        if (hostSlotIndex === undefined) {
            // Last player leaving, delete the game
            await gameStorage.deleteGame(gameId);
            logger.info(`Deleted pending game ${gameId} - last player left`);

            await WebSocketNotifications.lobbyGameRemoved(gameId);
            await WebSocketNotifications.gameUpdate(gameId, { ...game, status: 'COMPLETED' });

            return json({
                success: true,
                message: 'Game deleted - you were the last player',
                gameDeleted: true
            });
        } else {
            const updatedGame = { ...game, hostSlotIndex, lastUpdateAt: Date.now() };
            await gameStorage.saveGameStrong(updatedGame, expected);
            logger.info(`Player ${player.name} left pending game ${gameId}`);

            // Notify clients via WebSocket - send playerLeft with full game data
            await WebSocketNotifications.playerLeft(gameId, playerId, updatedGame);
            await WebSocketNotifications.lobbyGameUpdated(updatedGame);
            await WebSocketNotifications.gameUpdate(gameId, updatedGame);

            return json({
                success: true,
                message: `${player.name} left the game`,
                game: updatedGame
            });
        }
    } catch (error) {
        if (error instanceof VersionConflictError) {
            return json({ error: 'The roster changed. Please try again.' }, { status: 409 });
        }
        logger.error('Error processing quit:', error);
        return json({ error: error instanceof Error ? error.message : 'Failed to process quit' }, { status: 500 });
    }
};
