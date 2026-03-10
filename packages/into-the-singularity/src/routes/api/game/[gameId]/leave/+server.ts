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

        if (game.status === 'ACTIVE') {
            await storage.deleteGame(validGameId);
            logger.info(`Player left active game ${validGameId} (recorded as abandoned)`);
            return json({
                success: true,
                message: 'Left game',
                gameDeleted: true
            });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Can only leave pending or active games' }, { status: 400 });
        }

        const player = game.players.find(p => p.playerId === playerId);

        if (!player) {
            return json({ error: 'Player not found in this game' }, { status: 404 });
        }

        const remainingHumans = game.players.filter(p => !p.isAI && p.playerId !== playerId).length;
        if (remainingHumans === 0) {
            return await deleteGameWhenAllLeft(storage, validGameId);
        }

        return await removePlayerAndNotify(storage, game, validGameId, playerId, player);
    } catch (error) {
        return handleApiError(error, 'quitting game', { gameId: params.gameId, platform });
    }
};

async function deleteGameWhenAllLeft(
    storage: GameStorage,
    gameId: string
): Promise<Response> {
    await storage.deleteGame(gameId);
    logger.info(`Deleted pending game ${gameId} - all humans left`);
    return json({
        success: true,
        message: 'Game deleted - all players left',
        gameDeleted: true
    });
}

async function removePlayerAndNotify(
    storage: GameStorage,
    game: GameRecord,
    gameId: string,
    playerId: string,
    player: PlayerRecord
): Promise<Response> {
    const updatedPlayers = game.players.filter(p => p.playerId !== playerId);
    const updatedGame = {
        ...game,
        players: updatedPlayers,
        lastUpdateAt: Date.now()
    };
    await storage.saveGame(updatedGame);
    logger.info(`Player ${player.name} left pending game ${gameId}`);
    await WebSocketNotifications.playerLeft(gameId, playerId, updatedGame);
    return json({
        success: true,
        message: `${player.name} left the game`,
        game: updatedGame
    });
}
