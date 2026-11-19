import type { PlayerRecord } from '#lib/game/types.js';
import { logger } from 'multiplayer-framework/shared';

export interface GameFetchData {
    players?: PlayerRecord[];
    status?: string;
    winnerCompanyId?: string;
    winnerCompanyName?: string;
    endReason?: string;
    completedAt?: number;
}

const GAME_END_POLL_MILLISECONDS = 5000;

async function fetchGameEndData(gameId: string, signal: AbortSignal): Promise<GameFetchData | null> {
    const response = await fetch(`/api/game/${gameId}`, { signal });
    if (!response.ok) return null;
    return (await response.json()) as GameFetchData;
}

export interface GameEndPollOptions {
    /**
     * When true, stops scheduling further HTTP polls (e.g. game end already applied from WebSocket).
     * In-flight requests may still deliver one last payload.
     */
    shouldAbortPoll?: () => boolean;
}

/** Polls GET /api/game/:id for completion metadata. Prefer WebSocket-driven updates when connected; this is a fallback. */
export function startGameEndPoll(
    gameId: string | null,
    onData: (data: GameFetchData) => void,
    options: GameEndPollOptions = {}
): () => void {
    if (!gameId || typeof window === 'undefined') return () => {};
    const resolvedGameId = gameId;

    let stopped = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let currentController: AbortController | null = null;

    function shouldStop(): boolean {
        return stopped;
    }

    function shouldAbortFromClient(): boolean {
        return options.shouldAbortPoll?.() === true;
    }

    function scheduleNextPoll(runPoll: () => Promise<void>): void {
        timeoutId = setTimeout(() => {
            void runPoll();
        }, GAME_END_POLL_MILLISECONDS);
    }

    function shouldContinuePolling(data: GameFetchData | null): boolean {
        if (shouldStop()) return false;
        if (shouldAbortFromClient()) return false;
        if (data == null) return true;
        if (data.status === 'COMPLETED') return false;
        return true;
    }

    function handlePollData(data: GameFetchData): void {
        onData(data);
    }

    function scheduleIfNeeded(data: GameFetchData | null, runPoll: () => Promise<void>): void {
        if (!shouldContinuePolling(data)) return;
        scheduleNextPoll(runPoll);
    }

    function shouldIgnoreFetchError(controller: AbortController): boolean {
        if (controller.signal.aborted) return true;
        return shouldStop();
    }

    async function runPoll(): Promise<void> {
        if (shouldStop()) return;
        if (shouldAbortFromClient()) return;

        const controller = new AbortController();
        currentController = controller;
        try {
            const data = await fetchGameEndData(resolvedGameId, controller.signal);
            if (data != null) handlePollData(data);
            scheduleIfNeeded(data, runPoll);
        } catch (error) {
            if (shouldIgnoreFetchError(controller)) return;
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
