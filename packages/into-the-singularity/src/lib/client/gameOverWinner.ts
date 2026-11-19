import type { Company } from '#lib/game/types.js';
import { findCompanyById, type CompanyCollection } from '#lib/game/utils/companyUtils.js';

export interface PlayerForWinner {
    companyId?: string;
    name: string;
}

export interface GameStateWithCompanies {
    companies?: CompanyCollection;
}

export function getGameOverWinnerName(
    gameStateData: GameStateWithCompanies | null | undefined,
    gameWinnerCompanyId: string | undefined,
    gameWinnerCompanyName: string | undefined,
    players: PlayerForWinner[]
): string | null {
    if (gameWinnerCompanyName) return gameWinnerCompanyName;
    if (!gameWinnerCompanyId) return null;
    const winnerCompany: Company | undefined = findCompanyById(gameStateData?.companies, gameWinnerCompanyId);
    if (winnerCompany?.name) return winnerCompany.name;
    const winnerPlayer = players.find(p => p.companyId === gameWinnerCompanyId);
    return winnerPlayer?.name ?? null;
}
