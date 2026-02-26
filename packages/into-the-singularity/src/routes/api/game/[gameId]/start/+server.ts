/**
 * API endpoint to start a pending game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, requirePlatform, validateGameId } from '$lib/server/api-utils';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';
import {
    ensurePlayerSetups,
    fillUnfilledOpenSlotsWithEasyAi,
    initializeGameForStart,
    prepareActiveSlots,
    validateStartRequest
} from '$lib/server/game/gameStartHelpers';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const validGameId = validateGameId(params.gameId);
        if (!validGameId) {
            return json({ error: `Invalid game ID format: ${params.gameId}` }, { status: 400 });
        }

        const validPlatform = requirePlatform(platform);
        const gameStorage = GameStorage.create(validPlatform);
        const game = await gameStorage.getGame(validGameId);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        validateStartRequest(game);
        fillUnfilledOpenSlotsWithEasyAi(game);
        const activeSlots = prepareActiveSlots(game);
        const playerSetups = ensurePlayerSetups(game.players, game.playerSetups, activeSlots);
        initializeGameForStart(game, activeSlots, playerSetups);

        await gameStorage.saveGame(game);
        await startGameLoop(validGameId, gameStorage);
        await WebSocketNotifications.gameStarted(validGameId, game);

        logger.info(`Game ${validGameId} started with ${activeSlots.length} players`);
        return json({ success: true, gameId: validGameId, status: 'ACTIVE' });
    } catch (error) {
        return handleApiError(error, 'starting game', { gameId: params.gameId, platform });
    }
};
