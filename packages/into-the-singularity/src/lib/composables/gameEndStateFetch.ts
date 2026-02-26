import type { PlayerRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

export interface GameFetchData {
    players?: PlayerRecord[];
    status?: string;
    winnerCompanyId?: string;
    winnerCompanyName?: string;
    endReason?: string;
}

const GAME_END_POLL_MILLISECONDS = 5000;

async function parseGameFetchResponse(
    response: Response,
    cancelled: { current: boolean }
): Promise<GameFetchData | null> {
    if (cancelled.current) return null;
    if (!response.ok) {
        logger.warn(`Failed to fetch game data: ${response.status} ${response.statusText}`);
        return null;
    }
    const data = (await response.json()) as GameFetchData;
    return data;
}

/**
 * Fetches /api/game/{gameId} and calls onData with the JSON. Returns a cleanup that cancels in-flight.
 */
export function startGameEndFetch(
    gameId: string | null,
    onData: (data: GameFetchData) => void
): () => void {
    if (!gameId || typeof window === 'undefined') return () => {};
    const cancelled = { current: false };
    const url = `/api/game/${gameId}`;
    const fetchPromise = fetch(url);
    fetchPromise.then(async (response) => {
        const data = await parseGameFetchResponse(response, cancelled);
        if (cancelled.current || data == null) return;
        onData(data);
    });
    fetchPromise.catch((error) => {
        logger.warn('Failed to fetch players:', error);
    });
    return () => {
        cancelled.current = true;
    };
}

async function fetchGameOnce(
    gameId: string,
    cancelled: { current: boolean }
): Promise<GameFetchData | null> {
    if (cancelled.current) return null;
    const url = `/api/game/${gameId}`;
    const response = await fetch(url);
    if (cancelled.current) return null;
    if (!response.ok) return null;
    const data = (await response.json()) as GameFetchData;
    return data;
}

function runPollLoop(
    gameId: string,
    cancelled: { current: boolean },
    onData: (data: GameFetchData) => void
): void {
    if (cancelled.current) return;
    const fetchPromise = fetchGameOnce(gameId, cancelled);
    fetchPromise.then((data) => {
        if (cancelled.current || data == null) return;
        onData(data);
        if (data.status === 'COMPLETED') return;
        if (cancelled.current) return;
        const timeoutId = setTimeout(() => {
            runPollLoop(gameId, cancelled, onData);
        }, GAME_END_POLL_MILLISECONDS);
        void timeoutId;
    });
    fetchPromise.catch(() => {
        if (cancelled.current) return;
        const timeoutId = setTimeout(() => {
            runPollLoop(gameId, cancelled, onData);
        }, GAME_END_POLL_MILLISECONDS);
        void timeoutId;
    });
}

/**
 * Periodically polls /api/game/{gameId} so all players receive game-end state
 * even when WebSocket notifications are delayed or unavailable.
 */
export function startGameEndPoll(
    gameId: string | null,
    onData: (data: GameFetchData) => void
): () => void {
    if (!gameId || typeof window === 'undefined') return () => {};
    const cancelled = { current: false };
    runPollLoop(gameId, cancelled, onData);
    return () => {
        cancelled.current = true;
    };
}
