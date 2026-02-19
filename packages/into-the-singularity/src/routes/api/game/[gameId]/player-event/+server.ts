/**
 * Handle player events (disconnects, reconnects) from WebSocket worker or client
 * Disconnect: mark player as away and set their time vote to 0 (time stops for everyone).
 * Reconnect: clear away state so they can resume (client will re-send time vote).
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import { GameStorage, VersionConflictError } from '$lib/server/storage/GameStorage';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';

interface PlayerEventRequest {
    type: 'disconnect' | 'reconnect' | 'idle';
    playerId: string;
    timestamp: number;
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const { gameId } = params;
        if (!gameId || !gameId.startsWith('its-')) {
            return json({ error: `Invalid game ID format: ${gameId}` }, { status: 400 });
        }

        const body = (await request.json()) as PlayerEventRequest;

        logger.info(`[PlayerEvent] Game ${gameId}, Player ${body.playerId}, Event: ${body.type}`);

        if (!body.playerId) {
            return json({ error: 'playerId is required' }, { status: 400 });
        }

        if (body.type === 'reconnect') {
            return await handleReconnect(validPlatform, gameId, body.playerId);
        }

        if (body.type !== 'disconnect') {
            return json({ success: true, message: 'Player event acknowledged' });
        }

        return await handleDisconnect(validPlatform, gameId, body.playerId);
    } catch (error) {
        logger.error('[PlayerEvent] Error handling player event:', error);
        return handleApiError(error, 'handling player event', { gameId: params.gameId, platform });
    }
};

async function handleReconnect(platform: App.Platform, gameId: string, playerId: string): Promise<Response> {
    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game || !game.gameState) {
        return json({ success: true, message: 'Game not found (ignored)' });
    }

    const gameState = deserializeGameState(game.gameState);
    const macro = gameState.macro;
    if (!macro?.awayPlayerId || macro.awayPlayerId !== playerId) {
        return json({ success: true, message: 'Reconnect acknowledged (no away state for this player)' });
    }

    macro.awayPlayerId = null;
    macro.awayPlayerName = null;
    macro.awaySince = undefined;
    macro.bootVotes = new Set();

    game.gameState = gameState;

    const expectedLastUpdateAt = game.lastUpdateAt || 0;
    try {
        await storage.saveGame(game, expectedLastUpdateAt);
    } catch (error) {
        if (error instanceof VersionConflictError) {
            return json(
                {
                    error: 'Game was modified by another request. Please retry.',
                    code: 'VERSION_CONFLICT',
                    expectedLastUpdateAt: (error as VersionConflictError).expectedLastUpdateAt,
                    actualLastUpdateAt: (error as VersionConflictError).actualLastUpdateAt
                },
                { status: 409 }
            );
        }
        throw error;
    }

    WebSocketNotifications.gameUpdate(game).catch(() => {});
    return json({ success: true, message: 'Reconnect processed; away state cleared' });
}

async function handleDisconnect(platform: App.Platform, gameId: string, playerId: string): Promise<Response> {
    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) {
        return json({ success: true, message: 'Game not found (ignored)' });
    }

    // PENDING games: remove player on disconnect (same as before); if all humans left, delete game.
    if (game.status === 'PENDING') {
        const beforeCount = game.players.length;
        game.players = game.players.filter(p => p.playerId !== playerId);
        const remainingHumans = game.players.filter(p => !p.isAI).length;
        if (remainingHumans === 0) {
            await storage.deleteGame(gameId);
            return json({ success: true, removed: true, message: 'All humans left pending game; game deleted' });
        }
        const expectedLastUpdateAt = game.lastUpdateAt || 0;
        try {
            await storage.saveGame(game, expectedLastUpdateAt);
        } catch (e) {
            if (e instanceof VersionConflictError) {
                return json(
                    {
                        error: 'Version conflict',
                        code: 'VERSION_CONFLICT',
                        expectedLastUpdateAt: (e as VersionConflictError).expectedLastUpdateAt,
                        actualLastUpdateAt: (e as VersionConflictError).actualLastUpdateAt
                    },
                    { status: 409 }
                );
            }
            throw e;
        }
        WebSocketNotifications.gameUpdate(game).catch(() => {});
        return json({ success: true, removed: true, message: 'Player removed from pending game' });
    }

    // ACTIVE games: do not remove player; mark as away and set time vote to 0 so time stops.
    if (game.status !== 'ACTIVE' || !game.gameState) {
        return json({ success: true, message: 'Disconnect ignored (game not active or no state)' });
    }

    const gameState = deserializeGameState(game.gameState);
    const player = game.players.find(p => p.playerId === playerId);
    const playerName = player?.name ?? 'A player';

    gameState.timeControl.setPlayerVote(playerId, 0);
    const macro = gameState.macro;
    macro.awayPlayerId = playerId;
    macro.awayPlayerName = playerName;
    macro.awaySince = Date.now();
    macro.bootVotes = new Set<string>();

    // Update company time vote if present
    for (const c of gameState.companies.values()) {
        if (c.founderId === playerId) {
            c.timeVote = 0;
            break;
        }
    }

    game.gameState = gameState;

    const expectedLastUpdateAt = game.lastUpdateAt || 0;
    try {
        await storage.saveGame(game, expectedLastUpdateAt);
    } catch (error) {
        if (error instanceof VersionConflictError) {
            return json(
                {
                    error: 'Game was modified by another request. Please retry.',
                    code: 'VERSION_CONFLICT',
                    expectedLastUpdateAt: (error as VersionConflictError).expectedLastUpdateAt,
                    actualLastUpdateAt: (error as VersionConflictError).actualLastUpdateAt
                },
                { status: 409 }
            );
        }
        throw error;
    }

    WebSocketNotifications.gameUpdate(game).catch(() => {});

    return json({
        success: true,
        message: 'Player marked away; time stopped. Others can vote to boot.',
        awayPlayerId: playerId,
        awayPlayerName: playerName
    });
}
