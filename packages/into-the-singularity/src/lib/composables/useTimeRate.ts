import { fetchWithConflictRetry } from '$lib/utils/fetchWithConflictRetry';
import { logger } from 'multiplayer-framework/shared';
import type { GameState, PlayerRecord } from '$lib/game/types';
import {
    clampTimeRate,
    getHumanPlayerIds,
    syncLocalVoteBeforeRetry
} from '$lib/composables/timeRateHelpers';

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
        const players = context.getPlayers();
        const humanPlayerIds = getHumanPlayerIds(gameStateData, players);
        const voterSet = humanPlayerIds.size > 0 ? humanPlayerIds : undefined;
        return gameStateData.timeControl.calculateActualRate(voterSet);
    }

    function buildVoteRequestBody(playerId: string, rate: number): string {
        return JSON.stringify({
            action: 'time_vote',
            playerId,
            data: { rate }
        });
    }

    async function sendTimeRateVote(rate: number): Promise<void> {
        const gameId = context.getGameId();
        const playerId = context.getPlayerId();
        if (!gameId || !playerId) return;

        if (pendingTimeRateRequest != null) {
            pendingTimeRateRequest.abort();
        }

        const controller = new AbortController();
        pendingTimeRateRequest = controller;

        try {
            const url = `/api/game/${gameId}/action`;
            const body = buildVoteRequestBody(playerId, rate);
            const options = {
                method: 'POST' as const,
                headers: { 'Content-Type': 'application/json' },
                body,
                signal: controller.signal
            };
            const retryOptions = {
                maxRetries: 3,
                onBeforeRetry: () =>
                    syncLocalVoteBeforeRetry(gameId, context, rate)
            };
            const response = await fetchWithConflictRetry(url, options, retryOptions);

            if (!response.ok) {
                const errorText = await response.text();
                logger.error(`Failed to send time vote: ${errorText}`);
            }
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') return;
            logger.error('Error sending time vote:', error);
        } finally {
            if (pendingTimeRateRequest === controller) {
                pendingTimeRateRequest = null;
            }
        }
    }

    function applyLocalVote(gameStateData: GameState, playerId: string, newRate: number): void {
        const clamped = clampTimeRate(newRate);
        gameStateData.timeControl.playerVotes.set(playerId, clamped);
        context.incrementVoteUpdateCounter();
    }

    function scheduleDebouncedVoteSend(newRate: number): void {
        if (timeRateDebounceTimer != null) {
            clearTimeout(timeRateDebounceTimer);
            timeRateDebounceTimer = null;
        }
        timeRateDebounceTimer = setTimeout(() => {
            sendTimeRateVote(newRate);
            timeRateDebounceTimer = null;
        }, TIME_RATE_DEBOUNCE_MILLISECONDS);
    }

    function handleTimeRateChange(event: Event): void {
        const target = event.target as HTMLInputElement;
        const newRate = parseFloat(target.value);
        context.setRequestedTimeRate(newRate);

        const gameStateData = context.getGameState();
        const gameId = context.getGameId();
        const playerId = context.getPlayerId();
        if (!gameStateData || !gameId || !playerId) return;

        applyLocalVote(gameStateData, playerId, newRate);
        scheduleDebouncedVoteSend(newRate);
    }

    function cleanup(): void {
        if (timeRateDebounceTimer != null) {
            clearTimeout(timeRateDebounceTimer);
            timeRateDebounceTimer = null;
        }
        if (pendingTimeRateRequest != null) {
            pendingTimeRateRequest.abort();
            pendingTimeRateRequest = null;
        }
    }

    return {
        computeActualTimeRate,
        sendTimeRateVote,
        handleTimeRateChange,
        cleanup
    };
}
