import { fetchWithConflictRetry } from '#lib/utils/fetchWithConflictRetry.js';
import { logger } from 'multiplayer-framework/shared';
import type { GameState, PlayerRecord } from '#lib/game/types.js';
import { DEFAULT_MAX_TIME_RATE } from '#lib/game/constants/index.js';
import { clampTimeRate, getHumanPlayerIds, syncLocalVoteBeforeRetry } from '#lib/composables/timeRateHelpers.js';
import { parseTimeRateValue } from '#lib/composables/time-rate/timeRateParsing.js';
import { buildTimeRateVoteRequestBody } from '#lib/composables/time-rate/timeRateVoteRequest.js';

export interface UseTimeRateContext {
    getGameId: () => string | null;
    getPlayerId: () => string | null;
    getGameState: () => GameState | null;
    getPlayers: () => PlayerRecord[];
    getRequestedTimeRate: () => number;
    setRequestedTimeRate: (value: number) => void;
    incrementVoteUpdateCounter: () => void;
}

const TIME_RATE_DEBOUNCE_MILLISECONDS = 300;

export function useTimeRate(context: UseTimeRateContext) {
    let timeRateDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingTimeRateRequest: AbortController | null = null;

    function computeActualTimeRate(): number {
        const gameStateData = context.getGameState();
        if (!gameStateData) return 1;

        const serverRate = gameStateData.serverActualTimeRate;
        if (typeof serverRate === 'number' && Number.isFinite(serverRate)) {
            return serverRate;
        }

        const humanPlayerIds = getHumanPlayerIds(gameStateData, context.getPlayers());
        const voterSet = humanPlayerIds.size > 0 ? humanPlayerIds : undefined;
        return gameStateData.timeControl.calculateActualRate(voterSet);
    }

    function getVoteRequestContext(): { gameId: string; playerId: string } | null {
        const gameId = context.getGameId();
        const playerId = context.getPlayerId();
        if (!gameId || !playerId) return null;
        return { gameId, playerId };
    }

    function abortPendingVote(): void {
        if (pendingTimeRateRequest == null) return;
        pendingTimeRateRequest.abort();
        pendingTimeRateRequest = null;
    }

    function buildTimeRateVoteRequest(
        requestContext: { gameId: string; playerId: string },
        rate: number,
        signal: AbortSignal
    ): [string, RequestInit, { maxRetries: number; onBeforeRetry: () => Promise<void> }] {
        const url = `/api/game/${requestContext.gameId}/action`;
        const requestOptions: RequestInit = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: buildTimeRateVoteRequestBody(requestContext.playerId, rate),
            signal
        };
        const retryOptions = {
            maxRetries: 3,
            onBeforeRetry: () => syncLocalVoteBeforeRetry(requestContext.gameId, context, rate)
        };
        return [url, requestOptions, retryOptions];
    }

    async function performTimeRateVoteRequest(
        requestContext: { gameId: string; playerId: string },
        rate: number,
        controller: AbortController
    ): Promise<Response> {
        const [url, requestOptions, retryOptions] = buildTimeRateVoteRequest(requestContext, rate, controller.signal);
        return fetchWithConflictRetry(url, requestOptions, retryOptions);
    }

    async function handleTimeRateVoteFailure(response: Response): Promise<void> {
        if (response.ok) return;
        const errorText = await response.text();
        logger.error(`Failed to send time vote: ${errorText}`);
    }

    function handleTimeRateVoteError(error: unknown): void {
        if (error instanceof Error && error.name === 'AbortError') return;
        logger.error('Error sending time vote:', error);
    }

    function clearPendingController(controller: AbortController): void {
        if (pendingTimeRateRequest !== controller) return;
        pendingTimeRateRequest = null;
    }

    async function sendTimeRateVote(rate: number): Promise<void> {
        const requestContext = getVoteRequestContext();
        if (!requestContext) return;
        abortPendingVote();
        const controller = new AbortController();
        pendingTimeRateRequest = controller;
        try {
            const response = await performTimeRateVoteRequest(requestContext, rate, controller);
            await handleTimeRateVoteFailure(response);
        } catch (error) {
            handleTimeRateVoteError(error);
        } finally {
            clearPendingController(controller);
        }
    }

    function applyLocalVote(gameStateData: GameState, playerId: string, rate: number): void {
        const maxRate = gameStateData.config?.maxTimeRate ?? DEFAULT_MAX_TIME_RATE;
        gameStateData.timeControl.playerVotes.set(playerId, clampTimeRate(rate, maxRate));
        delete gameStateData.serverActualTimeRate;
        context.incrementVoteUpdateCounter();
    }

    function clearDebounceTimer(): void {
        if (timeRateDebounceTimer == null) return;
        clearTimeout(timeRateDebounceTimer);
        timeRateDebounceTimer = null;
    }

    function scheduleDebouncedVoteSend(rate: number): void {
        clearDebounceTimer();
        timeRateDebounceTimer = setTimeout(() => {
            void sendTimeRateVote(rate);
            timeRateDebounceTimer = null;
        }, TIME_RATE_DEBOUNCE_MILLISECONDS);
    }

    function getEventInputValue(event: Event): string | null {
        const target = event.target;
        if (!(target instanceof HTMLInputElement)) return null;
        return target.value;
    }

    function getValidatedTimeRate(event: Event): number | null {
        const rawValue = getEventInputValue(event);
        if (rawValue == null) return null;
        const gameStateData = context.getGameState();
        const maxRate = gameStateData?.config?.maxTimeRate ?? DEFAULT_MAX_TIME_RATE;
        return parseTimeRateValue(rawValue, maxRate);
    }

    function applyRequestedTimeRate(newRate: number): void {
        context.setRequestedTimeRate(newRate);
    }

    function updateLocalVote(newRate: number): void {
        const requestContext = getVoteRequestContext();
        const gameStateData = context.getGameState();
        if (!requestContext || !gameStateData) return;
        applyLocalVote(gameStateData, requestContext.playerId, newRate);
    }

    function handleTimeRateChange(event: Event): void {
        const newRate = getValidatedTimeRate(event);
        if (newRate == null) return;

        applyRequestedTimeRate(newRate);
        updateLocalVote(newRate);
        scheduleDebouncedVoteSend(newRate);
    }

    function cleanup(): void {
        clearDebounceTimer();
        abortPendingVote();
    }

    return {
        computeActualTimeRate,
        sendTimeRateVote,
        handleTimeRateChange,
        cleanup
    };
}
