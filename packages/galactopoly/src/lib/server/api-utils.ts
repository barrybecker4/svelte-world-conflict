/**
 * API utility functions
 */
import { json } from '@sveltejs/kit';
import { logger } from 'multiplayer-framework/shared';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import type { GameRecord, PlayerEventType, TokenType } from '$lib/game/entities/gameTypes';
import { VersionConflictError, GAME_SERVER_UNREACHABLE_MESSAGE } from '$lib/server/storage/GameStateStoreClient';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { generateShortGameId } from 'shared-ui';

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

    const gameStorage = GameStorage.create(platform!);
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
 * Saves game state with timestamp
 * Also records stats if the game just completed
 */
export async function saveGameState(
    game: GameRecord,
    gameState: GalactopolyGameState,
    gameStorage: GameStorage,
    platform?: App.Platform
): Promise<void> {
    const wasCompleted = game.status === 'COMPLETED';
    game.gameState = gameState.toJSON();
    game.status = gameState.state.status;
    const justCompleted = !wasCompleted && game.status === 'COMPLETED';

    const expectedLastUpdateAt = game.lastUpdateAt;
    // lastUpdateAt is set by DO store on write (monotonic) and returned to us.
    const { lastUpdateAt } = await gameStorage.saveGameStrong(game, expectedLastUpdateAt);
    game.lastUpdateAt = lastUpdateAt;

    // Record stats if game just completed
    if (justCompleted && platform) {
        try {
            const statsService = GameStatsService.create(platform);
            await statsService.recordGameCompleted(game);
        } catch (error) {
            // Don't fail the save if stats recording fails
            logger.error('Error recording game completion stats:', error);
        }
    }
}

/**
 * Notifies clients via WebSocket with error handling
 */
export async function notifyGameUpdate(
    gameId: string,
    gameState: any,
    actionType?: string,
    playerEvents?: any[]
): Promise<void> {
    try {
        await WebSocketNotifications.notifyGameUpdate(gameId, gameState, actionType, playerEvents);
    } catch (wsError) {
        logger.warn('WebSocket notification failed:', wsError);
    }
}

/**
 * Creates a standardized player event object
 */
export function createPlayerEvent(
    playerSlot: number,
    playerName: string,
    playerToken: TokenType,
    eventType: PlayerEventType,
    message: string
): {
    id: string;
    timestamp: number;
    playerSlotIndex: number;
    playerName: string;
    playerToken: TokenType;
    eventType: PlayerEventType;
    message: string;
} {
    return {
        id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        timestamp: Date.now(),
        playerSlotIndex: playerSlot,
        playerName,
        playerToken,
        eventType,
        message
    };
}
