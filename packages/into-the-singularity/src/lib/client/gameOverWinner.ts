import type { Company } from '$lib/game/types';

export interface PlayerForWinner {
    companyId?: string;
    name: string;
}

export interface GameStateWithCompanies {
    companies?: Record<string, Company> | Map<string, Company>;
}

export function getGameOverWinnerName(
    gameStateData: GameStateWithCompanies | null | undefined,
    gameWinnerCompanyId: string | undefined,
    gameWinnerCompanyName: string | undefined,
    players: PlayerForWinner[]
): string | null {
    if (gameWinnerCompanyName) return gameWinnerCompanyName;
    if (!gameWinnerCompanyId) return null;
    const companies = gameStateData?.companies;
    if (companies) {
        const companiesObj =
            companies instanceof Map ? Object.fromEntries(companies) : companies;
        const winnerCompany = (companiesObj as Record<string, Company>)[gameWinnerCompanyId];
        if (winnerCompany?.name) return winnerCompany.name;
    }
    const winnerPlayer = players.find((p) => p.companyId === gameWinnerCompanyId);
    return winnerPlayer?.name ?? null;
}
