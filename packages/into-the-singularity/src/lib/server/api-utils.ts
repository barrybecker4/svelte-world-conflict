/**
 * Utility functions for API routes
 */

import { json } from '@sveltejs/kit';
import { v4 as uuidv4 } from 'uuid';
import { logger } from 'multiplayer-framework/shared';
import type { GameConfiguration, PlayerSetup, GameState, GameStateData, GameRecord } from '$lib/game/types';
import { GameStorage, VersionConflictError } from '$lib/server/storage/GameStorage';

export { validateGameId, GAME_ID_PREFIX } from '$lib/utils/gameId';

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
    return new Set(game.players.filter(p => !p.isAI).map(p => p.playerId));
}
import { END_YEAR_OPTIONS } from '$lib/game/constants';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';
import { generateShortGameId } from 'shared-ui';
import { isTimeoutError } from './networkUtils';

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

/**
 * Handle API errors consistently.
 * Replaces generic timeout messages with diagnostic info (operation, cause, suggested action).
 */
export function handleApiError(error: unknown, operation: string, context?: Record<string, unknown>): Response {
    let errorMessage = error instanceof Error ? error.message : 'Unknown error';

    if (isTimeoutError(error)) {
        errorMessage = `Request timed out while ${operation}. The game server may be under load or temporarily unreachable. Please try again in a moment.`;
    } else if (
        typeof errorMessage === 'string' &&
        (errorMessage.toLowerCase().includes('operation was aborted') ||
            errorMessage.toLowerCase().includes('aborted due to timeout'))
    ) {
        errorMessage = `Request timed out while ${operation}. The server did not respond in time. Please try again.`;
    }

    logger.error(`Error ${operation}:`, error, context);

    return new Response(
        JSON.stringify({
            error: errorMessage,
            operation,
            ...context
        }),
        {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        }
    );
}

/**
 * Validate game configuration
 */
export function validateGameConfig(config: unknown): { valid: boolean; error?: string } {
    if (!config || typeof config !== 'object') {
        return { valid: false, error: 'Game configuration is required' };
    }

    const cfg = config as Partial<GameConfiguration>;

    if (typeof cfg.maxPlayers !== 'number' || cfg.maxPlayers < 2 || cfg.maxPlayers > 100) {
        return { valid: false, error: 'Max players must be between 2 and 100' };
    }

    if (typeof cfg.aiPlayerCount !== 'number' || cfg.aiPlayerCount < 0 || cfg.aiPlayerCount >= cfg.maxPlayers) {
        return { valid: false, error: 'AI player count must be between 0 and (maxPlayers - 1)' };
    }

    if (typeof cfg.baseTimeRate !== 'number' || cfg.baseTimeRate < 0 || cfg.baseTimeRate > 10) {
        return { valid: false, error: 'Base time rate must be between 0 and 10' };
    }

    const endCondition = cfg.endCondition;
    if (!endCondition || typeof endCondition !== 'object') {
        return { valid: false, error: 'End condition is required' };
    }
    const ec = endCondition as { type: string; year?: number };
    if (ec.type === 'endYear') {
        if (typeof ec.year !== 'number' || (END_YEAR_OPTIONS as readonly number[]).indexOf(ec.year) === -1) {
            return { valid: false, error: `End year must be one of ${END_YEAR_OPTIONS.join(', ')}` };
        }
    }

    const POLICY_VOTE_MS_MIN = 0;
    const POLICY_VOTE_MS_MAX = 5 * 60 * 1000;
    const POLICY_VOTE_MS_STEP = 30 * 1000;
    if (cfg.policyVoteTimeoutMs !== undefined) {
        if (
            typeof cfg.policyVoteTimeoutMs !== 'number' ||
            cfg.policyVoteTimeoutMs < POLICY_VOTE_MS_MIN ||
            cfg.policyVoteTimeoutMs > POLICY_VOTE_MS_MAX ||
            (cfg.policyVoteTimeoutMs !== 0 && (cfg.policyVoteTimeoutMs - POLICY_VOTE_MS_MIN) % POLICY_VOTE_MS_STEP !== 0)
        ) {
            return {
                valid: false,
                error: 'Policy vote timeout must be 0 (no vote) or between 30s and 5m in 30s steps'
            };
        }
    }

    return { valid: true };
}

/**
 * Validate player setup
 */
export function validatePlayerSetup(setup: unknown): { valid: boolean; error?: string } {
    if (!setup || typeof setup !== 'object') {
        return { valid: false, error: 'Player setup is required' };
    }

    const playerSetup = setup as Partial<PlayerSetup>;

    if (!playerSetup.companyName || typeof playerSetup.companyName !== 'string') {
        return { valid: false, error: 'Company name is required' };
    }

    const validIndustries = [
        'ai_ml',
        'robotics',
        'biotech',
        'energy',
        'finance',
        'semiconductors',
        'consumer_tech',
        'defense'
    ];
    if (!playerSetup.industry || !validIndustries.includes(playerSetup.industry)) {
        return { valid: false, error: 'Invalid industry' };
    }

    const validLocations = [
        'san_francisco',
        'austin',
        'new_york',
        'shenzhen',
        'london',
        'singapore',
        'berlin',
        'dubai'
    ];
    if (!playerSetup.location || !validLocations.includes(playerSetup.location)) {
        return { valid: false, error: 'Invalid location' };
    }

    const validTiers = ['seed', 'seriesA', 'established'];
    if (!playerSetup.startingTier || !validTiers.includes(playerSetup.startingTier)) {
        return { valid: false, error: 'Invalid starting tier' };
    }

    return { valid: true };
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
