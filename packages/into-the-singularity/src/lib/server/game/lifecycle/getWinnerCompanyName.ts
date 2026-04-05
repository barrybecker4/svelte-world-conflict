import type { GameRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

/**
 * Returns the winning company's name when the game has ended.
 * Used so clients can show "X won" without relying on local state.
 * When name cannot be resolved, logs diagnostics and returns null so the issue can be fixed at the source.
 */
export function getWinnerCompanyName(game: GameRecord): string | null {
    if (!game.winnerCompanyId) return null;

    const companyName = getWinnerNameFromCompanies(game);
    if (companyName != null) return companyName;

    const playerName = getWinnerNameFromPlayers(game);
    if (playerName != null) return playerName;

    logWinnerNameDiagnostics(game);
    return null;
}

function getWinnerNameFromCompanies(game: GameRecord): string | null {
    const companies = game.gameState?.companies;
    if (!companies) return null;

    const company = getCompanyById(companies, game.winnerCompanyId!);
    if (!company?.name) return null;

    const trimmed = (company.name as string).trim();
    return trimmed || null;
}

function getCompanyById(
    companies: Map<string, { name?: string }> | Record<string, { name?: string }>,
    companyId: string
): { name?: string } | undefined {
    if (companies instanceof Map) {
        return companies.get(companyId);
    }
    return (companies as Record<string, { name?: string }>)[companyId];
}

function getWinnerNameFromPlayers(game: GameRecord): string | null {
    const players = game.players;
    if (!players) return null;

    const winnerPlayer = players.find(p => p.companyId === game.winnerCompanyId);
    if (!winnerPlayer?.name) return null;

    const trimmed = (winnerPlayer.name as string).trim();
    return trimmed || null;
}

function getCompanyIds(companies: Map<string, unknown> | Record<string, unknown>): string[] {
    if (companies instanceof Map) {
        return Array.from(companies.keys());
    }
    return Object.keys(companies);
}

function logWinnerNameDiagnostics(game: GameRecord): void {
    const companies = game.gameState?.companies;
    const companyIds =
        companies != null ? getCompanyIds(companies as Map<string, unknown> | Record<string, unknown>) : [];
    const winnerCompanyId = game.winnerCompanyId!;
    const winnerInCompanies = companyIds.includes(winnerCompanyId);
    const company = companies != null ? getCompanyById(companies, winnerCompanyId) : undefined;
    const companyName = company?.name ?? '(missing or empty)';

    const players = game.players ?? [];
    const playerEntries = players.map(p => ({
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
            companyName,
            players: playerEntries
        }
    );
}
