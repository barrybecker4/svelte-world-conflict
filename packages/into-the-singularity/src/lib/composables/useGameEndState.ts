import type { GameStateData, GameState } from '$lib/game/types';
import type { GameFetchData } from '$lib/composables/gameEndStateFetch';
import { startGameEndFetch, startGameEndPoll } from '$lib/composables/gameEndStateFetch';

export type { GameFetchData };
export { startGameEndFetch, startGameEndPoll };

/** Human-readable explanation for each game end reason (shown in victory/defeat dialogs). */
export const GAME_END_REASON_LABELS: Record<string, string> = {
    last_standing:
        'Only one company remained (all others went bankrupt or quit).',
    end_year:
        'The game reached the configured end year; winner by highest net worth.',
    tie:
        'All companies went bankrupt.',
    singularity:
        'The technological singularity was reached; winner by highest net worth at that time.',
    humanity_wipeout:
        'Humanity was wiped out; no winner.',
    all_humans_out:
        'All human players went bankrupt or left; the game has ended.'
};

export function getGameEndReasonText(reason: string | undefined): string {
    if (!reason) return 'The game ended.';
    const label = GAME_END_REASON_LABELS[reason];
    if (label != null) return label;
    return `Game ended (${reason}).`;
}

const MONTH_NAMES = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

function toDate(value: Date | string): Date {
    return typeof value === 'string' ? new Date(value) : value;
}

/** Format game end date for display in victory/defeat dialogs. */
export function formatGameEndDate(date: Date | string | undefined): string | null {
    if (!date) return null;
    const dateValue = toDate(date);
    if (Number.isNaN(dateValue.getTime())) return null;
    const month = MONTH_NAMES[dateValue.getMonth()];
    const day = dateValue.getDate();
    const year = dateValue.getFullYear();
    return `${month} ${day}, ${year}`;
}

export interface GameEndState {
    gameStatus: string | null;
    gameWinnerCompanyId: string | undefined;
    gameEndReason: string | undefined;
    weWon: boolean;
    weWonLastStanding: boolean;
    showLeaveActions: boolean;
}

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
    if (companies instanceof Map) {
        return Array.from(companies.values());
    }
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
    if (!gameWinnerCompanyId || companyId !== gameWinnerCompanyId) return false;
    return true;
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
    if (gameEnded) return true;
    return false;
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
    if (record.winnerCompanyId !== undefined) {
        setters.setGameWinnerCompanyId(record.winnerCompanyId);
    }
    if (record.winnerCompanyName !== undefined) {
        setters.setGameWinnerCompanyName(record.winnerCompanyName);
    }
    if (record.endReason !== undefined) setters.setGameEndReason(record.endReason);
}
