import type { Company, GameState } from '#lib/game/types.js';

export function resolveCompaniesMap(gameState: GameState): Map<string, Company> {
    if (gameState.companies instanceof Map) {
        return gameState.companies;
    }

    gameState.companies = new Map(Object.entries((gameState.companies as Record<string, Company>) || {})) as Map<
        string,
        Company
    >;
    return gameState.companies;
}
