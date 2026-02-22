/**
 * API endpoint to start a pending game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, requirePlatform, validateGameId } from '$lib/server/api-utils';
import type { GameRecord, PlayerSlot } from '$lib/game/types';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';
import {
    convertSlotsToActive,
    ensurePlayerSetups,
    fillUnfilledOpenSlotsWithEasyAi,
    initializeGameForStart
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

        // Validate start request (fail fast)
        validateStartRequest(game);

        // "Start anyway": fill any unfilled Open slots with easy AI players.
        fillUnfilledOpenSlotsWithEasyAi(game);

        // Prepare active slots
        const activeSlots = prepareActiveSlots(game);

        // Ensure all players have setups (fail fast if missing)
        const playerSetups = ensurePlayerSetups(game.players, game.playerSetups, activeSlots);

        // Initialize game for start
        initializeGameForStart(game, activeSlots, playerSetups);

        // Save game
        await gameStorage.saveGame(game);

        // Start game loop (fail fast)
        await startGameLoop(validGameId, gameStorage);

        // Notify clients
        await WebSocketNotifications.gameStarted(validGameId, game);

        logger.info(`Game ${validGameId} started with ${activeSlots.length} players`);

        return json({
            success: true,
            gameId: validGameId,
            status: 'ACTIVE'
        });
    } catch (error) {
        return handleApiError(error, 'starting game', { gameId: params.gameId, platform });
    }
};

/**
 * Validate start request (throws on error)
 */
function validateStartRequest(game: GameRecord): void {
    if (game.status !== 'PENDING') {
        throw new Error(`Game is not in PENDING status (current: ${game.status})`);
    }

    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }
}

/**
 * Prepare active slots from game configuration
 */
function prepareActiveSlots(game: GameRecord): PlayerSlot[] {
    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }

    return convertSlotsToActive(game.pendingConfiguration.playerSlots, game.players);
}
