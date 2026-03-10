import type { GameStateData, GameState } from '$lib/game/types';

export interface GameEndStateSetters {
    setGameStatus: (value: string | null) => void;
    setGameWinnerCompanyId: (value: string | undefined) => void;
    setGameWinnerCompanyName: (value: string | undefined) => void;
    setGameEndReason: (value: string | undefined) => void;
}

function companiesToArray(
    gameStateData: GameStateData | GameState
): Array<{ status?: string; founderId?: string }> {
    const companies = gameStateData.companies;
    if (companies instanceof Map) return Array.from(companies.values());
    return Object.values(companies as Record<string, { status?: string; founderId?: string }>);
}

export function computeWeWonLastStanding(
    gameStateData: GameStateData | GameState | null,
    playerId: string | null
): boolean {
    if (!gameStateData?.companies || !playerId) return false;

    const companies = companiesToArray(gameStateData);
    const nonBankrupt = companies.filter((company) => company?.status !== 'bankrupt');
    if (nonBankrupt.length !== 1) return false;
    return nonBankrupt[0]?.founderId === playerId;
}

export function computeWeWon(
    weWonLastStanding: boolean,
    gameStatus: string | null,
    gameWinnerCompanyId: string | undefined,
    companyId: string | undefined
): boolean {
    if (weWonLastStanding) return true;
    if (gameStatus !== 'COMPLETED') return false;
    if (!gameWinnerCompanyId) return false;
    return companyId === gameWinnerCompanyId;
}

export function computeShowLeaveActions(
    hasQuitGame: boolean,
    companyStatus: string | undefined,
    weWon: boolean,
    gameEnded: boolean
): boolean {
    if (hasQuitGame) return true;
    if (companyStatus !== 'active') return true;
    if (weWon) return true;
    return gameEnded;
}

export function computeShowBankruptcyButton(
    companyStatus: string | undefined,
    hasQuitGame: boolean
): boolean {
    return companyStatus === 'active' && !hasQuitGame;
}

export function updateGameEndFromRecord(
    setters: GameEndStateSetters,
    record: {
        status?: string;
        winnerCompanyId?: string;
        winnerCompanyName?: string;
        endReason?: string;
    }
): void {
    if (record.status !== undefined) setters.setGameStatus(record.status);
    if (record.winnerCompanyId !== undefined) setters.setGameWinnerCompanyId(record.winnerCompanyId);
    if (record.winnerCompanyName !== undefined) {
        setters.setGameWinnerCompanyName(record.winnerCompanyName);
    }
    if (record.endReason !== undefined) setters.setGameEndReason(record.endReason);
}
