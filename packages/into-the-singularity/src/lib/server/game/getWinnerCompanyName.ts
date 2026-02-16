import type { GameRecord } from '$lib/game/types';

/**
 * Returns the winning company's name when the game has ended.
 * Used so clients can show "X won" without relying on local state.
 * Falls back to the winning player's name if company name is missing from state.
 */
export function getWinnerCompanyName(game: GameRecord): string | null {
    if (!game.winnerCompanyId) return null;
    const companies = game.gameState?.companies;
    if (companies) {
        const company =
            companies instanceof Map
                ? companies.get(game.winnerCompanyId)
                : (companies as Record<string, { name?: string }>)[game.winnerCompanyId];
        if (company?.name) {
            const trimmed = (company.name as string).trim();
            if (trimmed) return trimmed;
        }
    }
    const winnerPlayer = game.players?.find((p) => p.companyId === game.winnerCompanyId);
    if (winnerPlayer?.name) return (winnerPlayer.name as string).trim() || null;
    return null;
}
