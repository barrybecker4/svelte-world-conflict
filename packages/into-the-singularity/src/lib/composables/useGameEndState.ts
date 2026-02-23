import type { GameStateData, GameState, PlayerRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

/** Human-readable explanation for each game end reason (shown in victory/defeat dialogs). */
export const GAME_END_REASON_LABELS: Record<string, string> = {
    last_standing:
        'Only one company remained (all others went bankrupt or quit).',
    end_year:
        'The game reached the configured end year; winner by highest net worth.',
    tie:
        'All companies went bankrupt.',
    singularity:
        'The technological singularity was reached; winner by highest net worth at that time.'
};

export function getGameEndReasonText(reason: string | undefined): string {
    if (!reason) return 'The game ended.';
    return GAME_END_REASON_LABELS[reason] ?? `Game ended (${reason}).`;
}

/** Format game end date for display in victory/defeat dialogs. */
export function formatGameEndDate(date: Date | string | undefined): string | null {
    if (!date) return null;
    const d = typeof date === 'string' ? new Date(date) : date;
    if (Number.isNaN(d.getTime())) return null;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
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
    setGameStatus: (v: string | null) => void;
    setGameWinnerCompanyId: (v: string | undefined) => void;
    setGameWinnerCompanyName: (v: string | undefined) => void;
    setGameEndReason: (v: string | undefined) => void;
}

export function computeWeWonLastStanding(
    gameStateData: GameStateData | GameState | null,
    playerId: string | null
): boolean {
    if (!gameStateData?.companies || !playerId) return false;
    const companies =
        gameStateData.companies instanceof Map
            ? Array.from(gameStateData.companies.values())
            : Object.values(gameStateData.companies as Record<string, { status?: string; founderId?: string }>);
    const nonBankrupt = companies.filter(c => c?.status !== 'bankrupt');
    return nonBankrupt.length === 1 && nonBankrupt[0]?.founderId === playerId;
}

export function computeWeWon(
    weWonLastStanding: boolean,
    gameStatus: string | null,
    gameWinnerCompanyId: string | undefined,
    companyId: string | undefined
): boolean {
    if (weWonLastStanding) return true;
    if (gameStatus === 'COMPLETED' && gameWinnerCompanyId && companyId === gameWinnerCompanyId) return true;
    return false;
}

export function computeShowLeaveActions(
    hasQuitGame: boolean,
    companyStatus: string | undefined,
    weWon: boolean,
    gameEnded: boolean
): boolean {
    return hasQuitGame || companyStatus !== 'active' || weWon || gameEnded;
}

export function updateGameEndFromRecord(
    setters: GameEndStateSetters,
    record: { status?: string; winnerCompanyId?: string; winnerCompanyName?: string; endReason?: string }
): void {
    if (record.status !== undefined) setters.setGameStatus(record.status);
    if (record.winnerCompanyId !== undefined) setters.setGameWinnerCompanyId(record.winnerCompanyId);
    if (record.winnerCompanyName !== undefined) setters.setGameWinnerCompanyName(record.winnerCompanyName);
    if (record.endReason !== undefined) setters.setGameEndReason(record.endReason);
}

export interface GameFetchData {
    players?: PlayerRecord[];
    status?: string;
    winnerCompanyId?: string;
    winnerCompanyName?: string;
    endReason?: string;
}

const GAME_END_POLL_MS = 5000;

/**
 * Fetches /api/game/{gameId} and calls onData with the JSON. Returns a cleanup that cancels in-flight.
 */
export function startGameEndFetch(gameId: string | null, onData: (data: GameFetchData) => void): () => void {
    if (!gameId || typeof window === 'undefined') return () => {};
    let cancelled = false;
    fetch(`/api/game/${gameId}`)
        .then(async res => {
            if (cancelled) return null;
            if (!res.ok) {
                logger.warn(`Failed to fetch game data: ${res.status} ${res.statusText}`);
                return null;
            }
            return (await res.json()) as GameFetchData;
        })
        .then(data => {
            if (cancelled || !data) return;
            onData(data);
        })
        .catch(err => logger.warn('Failed to fetch players:', err));
    return () => {
        cancelled = true;
    };
}

/**
 * Periodically polls /api/game/{gameId} so all players (including losers) receive game-end
 * state even when WebSocket notifications are delayed or unavailable.
 */
export function startGameEndPoll(gameId: string | null, onData: (data: GameFetchData) => void): () => void {
    if (!gameId || typeof window === 'undefined') return () => {};
    let cancelled = false;
    const poll = () => {
        if (cancelled) return;
        fetch(`/api/game/${gameId}`)
            .then(async res => {
                if (cancelled) return null;
                if (!res.ok) return null;
                return (await res.json()) as GameFetchData;
            })
            .then(data => {
                if (cancelled || !data) return;
                onData(data);
                if (data.status === 'COMPLETED') return;
                if (!cancelled) setTimeout(poll, GAME_END_POLL_MS);
            })
            .catch(() => {
                if (!cancelled) setTimeout(poll, GAME_END_POLL_MS);
            });
    };
    poll();
    return () => {
        cancelled = true;
    };
}
