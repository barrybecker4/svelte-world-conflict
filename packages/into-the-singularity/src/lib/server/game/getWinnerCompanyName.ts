import type { GameRecord } from '$lib/game/types';

/**
 * Returns the winning company's name when the game has ended.
 * Used so clients can show "X won" without relying on local state.
 */
export function getWinnerCompanyName(game: GameRecord): string | null {
    if (!game.winnerCompanyId) return null;
    const companies = game.gameState?.companies;
    if (!companies) return null;
    const company =
        companies instanceof Map
            ? companies.get(game.winnerCompanyId)
            : (companies as Record<string, { name?: string }>)[game.winnerCompanyId];
    if (company?.name) return (company.name as string).trim() || null;
    return null;
}
