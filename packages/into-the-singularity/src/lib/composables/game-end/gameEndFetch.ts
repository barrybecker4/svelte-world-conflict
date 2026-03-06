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

async function fetchGameEndData(
    gameId: string,
    signal: AbortSignal
): Promise<GameFetchData | null> {
    const response = await fetch(`/api/game/${gameId}`, { signal });
    if (!response.ok) return null;
    return (await response.json()) as GameFetchData;
}

export function startGameEndPoll(
    gameId: string | null,
    onData: (data: GameFetchData) => void
): () => void {
    if (!gameId || typeof window === 'undefined') return () => {};
    const resolvedGameId = gameId;

    let stopped = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let currentController: AbortController | null = null;

    function shouldStop(): boolean {
        return stopped;
    }

    function scheduleNextPoll(runPoll: () => Promise<void>): void {
        timeoutId = setTimeout(() => {
            void runPoll();
        }, GAME_END_POLL_MILLISECONDS);
    }

    async function runPoll(): Promise<void> {
        if (shouldStop()) return;

        currentController = new AbortController();
        try {
            const data = await fetchGameEndData(resolvedGameId, currentController.signal);
            if (shouldStop() || data == null) {
                if (!shouldStop()) scheduleNextPoll(runPoll);
                return;
            }

            onData(data);
            if (data.status === 'COMPLETED') return;
            scheduleNextPoll(runPoll);
        } catch (error) {
            if (currentController.signal.aborted || shouldStop()) return;
            logger.warn('Failed to fetch game-end state:', error);
            scheduleNextPoll(runPoll);
        } finally {
            currentController = null;
        }
    }

    void runPoll();

    return () => {
        stopped = true;
        currentController?.abort();
        if (timeoutId == null) return;
        clearTimeout(timeoutId);
        timeoutId = null;
    };
}
