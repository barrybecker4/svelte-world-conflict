import type { GameRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

/**
 * Returns the winning company's name when the game has ended.
 * Used so clients can show "X won" without relying on local state.
 * When name cannot be resolved, logs diagnostics and returns null so the issue can be fixed at the source.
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

    logWinnerNameDiagnostics(game);
    return null;
}

function logWinnerNameDiagnostics(game: GameRecord): void {
    const companies = game.gameState?.companies;
    const companyIds = companies
        ? companies instanceof Map
            ? Array.from(companies.keys())
            : Object.keys(companies as Record<string, unknown>)
        : [];
    const winnerInCompanies = companyIds.includes(game.winnerCompanyId!);
    const company = companies
        ? companies instanceof Map
            ? companies.get(game.winnerCompanyId!)
            : (companies as Record<string, { name?: string }>)[game.winnerCompanyId!]
        : undefined;
    const playerEntries = (game.players ?? []).map((p) => ({
        playerId: p.playerId,
        companyId: p.companyId,
        name: p.name
    }));

    logger.warn(
        '[getWinnerCompanyName] Winner name could not be resolved. Fix the code path that sets game state so winner company/player name is available.',
        {
            gameId: game.gameId,
            winnerCompanyId: game.winnerCompanyId,
            hasGameState: !!game.gameState,
            hasCompanies: !!companies,
            companyIds,
            winnerInCompanies,
            companyName: company?.name ?? '(missing or empty)',
            players: playerEntries
        }
    );
}
