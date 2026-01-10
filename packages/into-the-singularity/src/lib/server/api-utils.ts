/**
 * Utility functions for API routes
 */

import { v4 as uuidv4 } from 'uuid';
import { logger } from 'multiplayer-framework/shared';

/**
 * Generate a unique game ID
 */
export function generateGameId(): string {
    return `its-${uuidv4()}`;
}

/**
 * Generate a unique player ID
 */
export function generatePlayerId(): string {
    return `player-${uuidv4()}`;
}

/**
 * Handle API errors consistently
 */
export function handleApiError(
    error: unknown,
    operation: string,
    context?: Record<string, any>
): Response {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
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
export function validateGameConfig(config: any): { valid: boolean; error?: string } {
    if (!config.gameName || typeof config.gameName !== 'string') {
        return { valid: false, error: 'Game name is required' };
    }

    if (config.maxPlayers < 2 || config.maxPlayers > 100) {
        return { valid: false, error: 'Max players must be between 2 and 100' };
    }

    if (config.aiPlayerCount < 0 || config.aiPlayerCount >= config.maxPlayers) {
        return { valid: false, error: 'AI player count must be between 0 and (maxPlayers - 1)' };
    }

    if (config.baseTimeRate < 1 || config.baseTimeRate > 10) {
        return { valid: false, error: 'Base time rate must be between 1 and 10' };
    }

    return { valid: true };
}

/**
 * Validate player setup
 */
export function validatePlayerSetup(setup: any): { valid: boolean; error?: string } {
    if (!setup.companyName || typeof setup.companyName !== 'string') {
        return { valid: false, error: 'Company name is required' };
    }

    const validIndustries = ['ai_ml', 'robotics', 'biotech', 'energy', 'finance', 'semiconductors', 'consumer_tech', 'defense'];
    if (!validIndustries.includes(setup.industry)) {
        return { valid: false, error: 'Invalid industry' };
    }

    const validLocations = ['san_francisco', 'austin', 'new_york', 'shenzhen', 'london', 'singapore', 'berlin', 'dubai'];
    if (!validLocations.includes(setup.location)) {
        return { valid: false, error: 'Invalid location' };
    }

    const validTiers = ['seed', 'seriesA', 'established'];
    if (!validTiers.includes(setup.startingTier)) {
        return { valid: false, error: 'Invalid starting tier' };
    }

    return { valid: true };
}
