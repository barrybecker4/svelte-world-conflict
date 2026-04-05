/**
 * Utility functions for API routes
 */

import { json } from '@sveltejs/kit';
import { v4 as uuidv4 } from 'uuid';
import { logger } from 'multiplayer-framework/shared';
import type { GameState, GameStateData, GameRecord } from '$lib/game/types';
import { GameStorage, VersionConflictError } from '$lib/server/storage/GameStorage';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';
import { generateShortGameId } from 'shared-ui';
import { isTimeoutError } from './networkUtils';
import { validateGameId, GAME_ID_PREFIX } from '$lib/utils/gameId';

export { validateGameId, GAME_ID_PREFIX };
export { validateGameConfig, validatePlayerSetup } from './api-utilsValidate';

export type ParsedValidGameId =
    | { ok: true; gameId: string }
    | { ok: false; response: Response };

export function parseValidGameIdParam(rawGameId: string | undefined): ParsedValidGameId {
    const gameId = validateGameId(rawGameId);
    if (gameId) {
        return { ok: true, gameId };
    }
    const displayId = rawGameId ?? '(empty)';
    return {
        ok: false,
        response: json(
            { error: `Invalid game ID format. Expected game ID starting with 'its-', got: ${displayId}` },
            { status: 400 }
        )
    };
}

/**
 * Build standard 409 response for version conflicts
 */
export function versionConflictResponse(err: VersionConflictError): Response {
    return json(
        {
            error: err.message,
            code: 'VERSION_CONFLICT',
            expectedLastUpdateAt: err.expectedLastUpdateAt,
            actualLastUpdateAt: err.actualLastUpdateAt
        },
        { status: 409 }
    );
}

/**
 * Save game with version conflict handling. Returns 409 Response on conflict, null on success. Throws on other errors.
 */
export async function saveGameWithConflictHandling(
    storage: GameStorage,
    game: GameRecord,
    expectedLastUpdateAt: number
): Promise<Response | null> {
    try {
        await storage.saveGame(game, expectedLastUpdateAt);
        return null;
    } catch (err) {
        if (err instanceof VersionConflictError) return versionConflictResponse(err);
        throw err;
    }
}

/**
 * Get set of human player IDs (excludes AI) for time rate calculation and serialization
 */
export function getHumanPlayerIds(game: GameRecord): Set<string> {
    const players = game.players;
    const humanPlayers = players.filter(p => !p.isAI);
    const playerIds = humanPlayers.map(p => p.playerId);
    return new Set(playerIds);
}

/**
 * Generate a unique game ID with 'its-' prefix
 */
export function generateGameId(): string {
    return generateShortGameId('its');
}

/**
 * Generate a unique player ID
 */
export function generatePlayerId(): string {
    return `player-${uuidv4()}`;
}

function getErrorMessageForApiError(error: unknown, operation: string): string {
    const defaultMessage = error instanceof Error ? error.message : 'Unknown error';
    if (isTimeoutError(error)) {
        return `Request timed out while ${operation}. The game server may be under load or temporarily unreachable. Please try again in a moment.`;
    }
    if (typeof defaultMessage !== 'string') return 'Unknown error';
    const lower = defaultMessage.toLowerCase();
    if (lower.includes('operation was aborted') || lower.includes('aborted due to timeout')) {
        return `Request timed out while ${operation}. The server did not respond in time. Please try again.`;
    }
    return defaultMessage;
}

/**
 * Handle API errors consistently.
 * Replaces generic timeout messages with diagnostic info (operation, cause, suggested action).
 */
export function handleApiError(error: unknown, operation: string, context?: Record<string, unknown>): Response {
    const errorMessage = getErrorMessageForApiError(error, operation);
    logger.error(`Error ${operation}:`, error, context);

    const body = JSON.stringify({
        error: errorMessage,
        operation,
        ...context
    });
    return new Response(body, {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
    });
}

/**
 * Require platform to be available, throw error if missing (fail fast)
 */
export function requirePlatform(platform: App.Platform | undefined): App.Platform {
    if (!platform) {
        throw new Error('Platform not available');
    }
    return platform;
}

/**
 * Serialize game state for JSON response
 * Uses the existing serializeGameState utility with proper types
 * @param humanPlayerIds Optional set of human player IDs to use when calculating actualRate
 */
export function serializeGameStateForResponse(gameState: GameState, humanPlayerIds?: Set<string>): GameStateData {
    return serializeGameState(gameState, humanPlayerIds);
}
