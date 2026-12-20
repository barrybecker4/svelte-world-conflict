/**
 * API endpoint for leaving a game (from waiting room)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { removePlayerFromGame } from '#lib/server/storage/GameRecordOperations.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { requirePlatform } from 'multiplayer-framework/server';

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

        const gameStorage = GameStorage.create(requirePlatform(platform));
        const game = await gameStorage.loadGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const playerSlotIndex = parseInt(playerId);
        const player = game.players.find((p: Player) => p.slotIndex === playerSlotIndex);

        if (!player || player.isAI) {
            return json({ error: 'Player not found in this game' }, { status: 404 });
        }
        if (body.playerName !== undefined && body.playerName.trim() !== player.name) {
            return json({ error: 'Seat no longer belongs to this player' }, { status: 409 });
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
    const expected = game.lastUpdateAt;
    const currentHost = game.hostSlotIndex ?? game.players.find(p => !p.isAI)?.slotIndex;
    const host = game.players.find(p => !p.isAI && p.slotIndex !== playerSlotIndex &&
        (currentHost === playerSlotIndex ? !game.rematchArrivedSlots || game.rematchArrivedSlots.includes(p.slotIndex) : p.slotIndex === currentHost));
    game.hostSlotIndex = host?.slotIndex;
    const removed = await removePlayerFromGame(game, playerSlotIndex, async updated => {
        if (host) await gameStorage.saveGame(updated, expected);
        else await gameStorage.deleteGame(gameId);
    });
    if (!removed) return json({ error: 'Seat is unavailable' }, { status: 409 });
    if (!host) {
        await WebSocketNotifications.lobbyGameRemoved(gameId);
        await WebSocketNotifications.pendingGameUpdate({ ...game, status: 'COMPLETED' });
        return json({ success: true, gameDeleted: true });
    }
    await WebSocketNotifications.playerLeft(gameId, playerId, game);
    await WebSocketNotifications.notifyLobbyRosterChange(game, false);
    return json({ success: true, message: `${player.name} left the game`, game: { ...game, hostSlotIndex: host.slotIndex } });
}
