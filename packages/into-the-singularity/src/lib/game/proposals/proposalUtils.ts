/**
 * Shared utilities for proposal route (player/company resolution, Map normalization)
 */

import type { Company, GameRecord, GameState, PlayerRecord } from '$lib/game/types';

/**
 * Find company ID for a player by founderId
 */
export function findCompanyIdByFounderId(
    companies: Map<string, Company>,
    founderId: string
): string | undefined {
    const c = Array.from(companies.values()).find(company => company.founderId === founderId);
    return c?.id;
}

/**
 * Ensure gameState.companies is a Map (handles deserialization from KV)
 */
export function resolveCompaniesMap(gameState: GameState): Map<string, Company> {
    if (gameState.companies instanceof Map) {
        return gameState.companies;
    }
    gameState.companies = new Map(
        Object.entries((gameState.companies as Record<string, Company>) || {})
    ) as Map<string, Company>;
    return gameState.companies;
}

/**
 * Get players list: use game.players when present, else derive from companies
 */
export function resolvePlayersList(game: GameRecord, companies: Map<string, Company>): PlayerRecord[] {
    if (Array.isArray(game.players) && game.players.length > 0) {
        return game.players;
    }
    return Array.from(companies.values()).map(c => ({
        playerId: c.founderId,
        companyId: c.id,
        name: c.name,
        isAI: false,
        joinedAt: 0
    }));
}
