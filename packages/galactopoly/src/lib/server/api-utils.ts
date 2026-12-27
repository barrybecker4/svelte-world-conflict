/**
 * API utility functions
 */
import { json } from '@sveltejs/kit';
import { logger } from 'multiplayer-framework/shared';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { reduceGalactopoly, type ReduceGalactopolyResult } from '#lib/game/actions/reduce.js';
import { stateForPersistence } from '#lib/game/actions/stateForPersistence.js';
import type { GalactopolyAction } from '#lib/game/actions/types.js';
import { broadcastGameAction, broadcastGameSnapshot } from '#lib/server/websocket/gameBroadcast.js';
import type { GameRecord } from '#lib/game/entities/gameTypes.js';
import { VersionConflictError, GAME_SERVER_UNREACHABLE_MESSAGE } from '#lib/server/storage/GameStateStoreClient.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { appendPlayerEventHistory } from '#lib/game/utils/playerEventHistory.js';
import { generateShortGameId } from 'shared-ui';
import { requirePlatform } from 'multiplayer-framework/server';

export function generateGameId(): string {
    return generateShortGameId('gp');
}

export function handleApiError(error: unknown, operation: string, context?: Record<string, any>): Response {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    if (error instanceof VersionConflictError) {
        logger.warn(`Version conflict during ${operation}:`, {
            error: errorMessage,
            expectedLastUpdateAt: error.expectedLastUpdateAt,
            actualLastUpdateAt: error.actualLastUpdateAt,
            ...context
        });
        return json(
            {
                error: errorMessage,
                expectedLastUpdateAt: error.expectedLastUpdateAt,
                actualLastUpdateAt: error.actualLastUpdateAt
            },
            { status: 409 }
        );
    }
    if (errorMessage === GAME_SERVER_UNREACHABLE_MESSAGE) {
        logger.warn(`Game server unreachable during ${operation}`, context ?? {});
        return json({ error: errorMessage }, { status: 503 });
    }
    if (error instanceof Error) {
        return json({ error: errorMessage }, { status: 400 });
    }
    logger.error(`Error ${operation}:`, error, context);
    return json({ error: errorMessage }, { status: 500 });
}

/**
 * Validates platform environment
 */
export function validatePlatform(platform: App.Platform | undefined): Response | null {
    if (!platform?.env?.GALACTOPOLY_KV) {
        return json(
            {
                error: 'GALACTOPOLY_KV is not available. In local dev, run `npm run dev:wrangler` from packages/galactopoly.'
            },
            { status: 500 }
        );
    }
    return null;
}

/**
 * Validates gameId and loads game with gameState
 * Returns validation error response or null if valid
 */
export async function validateAndLoadGame(
    gameId: string | undefined,
    platform: App.Platform | undefined,
    validateTurn: boolean = false,
    playerSlot?: number
): Promise<
    | { error: Response }
    | { gameStorage: GameStorage; game: GameRecord; gameState: GalactopolyGameState; playerSlot: number }
> {
    if (!gameId) {
        return { error: json({ error: 'Game ID is required' }, { status: 400 }) };
    }

    const platformError = validatePlatform(platform);
    if (platformError) {
        return { error: platformError };
    }

    const gameStorage = GameStorage.create(requirePlatform(platform));
    // Strongly-consistent path for ACTIVE games (uses websocket worker Durable Object store)
    const game = await gameStorage.getGameStrong(gameId);

    if (!game || !game.gameState) {
        return { error: json({ error: 'Game not found' }, { status: 404 }) };
    }

    const gameState = GalactopolyGameState.fromJSON(game.gameState);

    if (validateTurn && playerSlot !== undefined) {
        if (gameState.currentPlayerSlot !== playerSlot) {
            logger.warn('[turn-validation] Not your turn', {
                gameId,
                requestedPlayerSlot: playerSlot,
                currentPlayerSlot: gameState.currentPlayerSlot,
                turnNumber: gameState.turnNumber,
                lastUpdateAt: game.lastUpdateAt
            });
            return { error: json({ error: 'Not your turn' }, { status: 400 }) };
        }
    }

    return { gameStorage, game, gameState, playerSlot: playerSlot! };
}

/**
 * Apply one action, persist stripped state, and broadcast gameAction.
 */
export async function persistAndBroadcastAction(
    gameId: string,
    game: GameRecord,
    gameState: GalactopolyGameState,
    action: GalactopolyAction,
    gameStorage: GameStorage,
    platform?: App.Platform
): Promise<ReduceGalactopolyResult> {
    const wasCompleted = game.status === 'COMPLETED';
    const stateData = gameState.state;
    const result = reduceGalactopoly(stateData, action);

    game.gameState = stateForPersistence(stateData);
    game.status = stateData.status;
    const justCompleted = !wasCompleted && game.status === 'COMPLETED';

    const expectedLastUpdateAt = game.lastUpdateAt;
    const { lastUpdateAt } = await gameStorage.saveGameStrong(game, expectedLastUpdateAt);
    game.lastUpdateAt = lastUpdateAt;

    if (justCompleted && platform) {
        try {
            const statsService = GameStatsService.create(platform);
            await statsService.recordGameCompleted(game);
        } catch (error) {
            logger.error('Error recording game completion stats:', error);
        }
    }

    try {
        await broadcastGameAction(gameId, stateData, action, result);
        if (stateData.status === 'COMPLETED') {
            await broadcastGameSnapshot(gameId, stateData);
        }
    } catch (error) {
        logger.warn(`WebSocket broadcast failed for ${action.type} on game ${gameId}:`, error);
    }

    return result;
}

/**
 * Persist current state and broadcast gameSnapshot (optional presentation for AI batches).
 */
export async function persistAndBroadcastSnapshot(
    gameId: string,
    game: GameRecord,
    gameState: GalactopolyGameState,
    gameStorage: GameStorage,
    platform?: App.Platform,
    presentation?: ReduceGalactopolyResult
): Promise<void> {
    const wasCompleted = game.status === 'COMPLETED';
    const stateData = gameState.state;
    appendPlayerEventHistory(stateData, presentation?.presentation?.playerEvents);

    game.gameState = stateForPersistence(stateData);
    game.status = stateData.status;
    const justCompleted = !wasCompleted && game.status === 'COMPLETED';

    const expectedLastUpdateAt = game.lastUpdateAt;
    const { lastUpdateAt } = await gameStorage.saveGameStrong(game, expectedLastUpdateAt);
    game.lastUpdateAt = lastUpdateAt;

    if (justCompleted && platform) {
        try {
            const statsService = GameStatsService.create(platform);
            await statsService.recordGameCompleted(game);
        } catch (error) {
            logger.error('Error recording game completion stats:', error);
        }
    }

    try {
        await broadcastGameSnapshot(gameId, stateData, presentation);
    } catch (error) {
        logger.warn(`WebSocket snapshot broadcast failed for game ${gameId}:`, error);
    }
}
