import { get } from 'svelte/store';
import { gameState } from '$lib/stores/gameState';
import { updateGameState } from '$lib/stores/gameState';
import { fetchWithConflictRetry } from '$lib/utils/fetchWithConflictRetry';
import { logger } from 'multiplayer-framework/shared';
import type { GameState, PlayerRecord } from '$lib/game/types';

export interface UseTimeRateContext {
    getGameId: () => string | null;
    getPlayerId: () => string | null;
    getGameState: () => GameState | null;
    getPlayers: () => PlayerRecord[];
    getRequestedTimeRate: () => number;
    setRequestedTimeRate: (v: number) => void;
    incrementVoteUpdateCounter: () => void;
}

export function useTimeRate(context: UseTimeRateContext) {
    let timeRateDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingTimeRateRequest: AbortController | null = null;

    function computeActualTimeRate(): number {
        const gameStateData = context.getGameState();
        if (!gameStateData) return 1;

        const humanPlayerIds = new Set<string>();
        for (const [voterId] of gameStateData.timeControl.playerVotes.entries()) {
            humanPlayerIds.add(voterId);
        }

        const players = context.getPlayers();
        if (players.length > 0) {
            const aiPlayerIds = new Set(players.filter((p) => p.isAI).map((p) => p.playerId));
            for (const aiId of aiPlayerIds) {
                humanPlayerIds.delete(aiId);
            }
        }

        return gameStateData.timeControl.calculateActualRate(
            humanPlayerIds.size > 0 ? humanPlayerIds : undefined
        );
    }

    async function sendTimeRateVote(rate: number, retryCount: number = 0): Promise<void> {
        const gameId = context.getGameId();
        const playerId = context.getPlayerId();
        if (!gameId || !playerId) return;

        if (pendingTimeRateRequest) {
            pendingTimeRateRequest.abort();
        }

        const controller = new AbortController();
        pendingTimeRateRequest = controller;

        try {
            const response = await fetchWithConflictRetry(
                `/api/game/${gameId}/action`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'time_vote',
                        playerId,
                        data: { rate }
                    }),
                    signal: controller.signal
                },
                {
                    maxRetries: 3,
                    onBeforeRetry: async () => {
                        try {
                            const gameResponse = await fetch(`/api/game/${gameId}`);
                            if (gameResponse.ok) {
                                const gameData = (await gameResponse.json()) as { gameState?: unknown };
                                if (gameData.gameState) {
                                    const pid = context.getPlayerId();
                                    updateGameState(gameData.gameState as Parameters<typeof updateGameState>[0], pid);
                                    const state = get(gameState);
                                    if (state && pid) {
                                        const clampedRate = Math.max(0, Math.min(10, rate));
                                        state.timeControl.playerVotes.set(pid, clampedRate);
                                        context.incrementVoteUpdateCounter();
                                    }
                                }
                            }
                        } catch {
                            // ignore
                        }
                    }
                }
            );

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

    function handleTimeRateChange(event: Event): void {
        const target = event.target as HTMLInputElement;
        const newRate = parseFloat(target.value);
        context.setRequestedTimeRate(newRate);

        const gameStateData = context.getGameState();
        const gameId = context.getGameId();
        const playerId = context.getPlayerId();
        if (!gameStateData || !gameId || !playerId) return;

        const clampedRate = Math.max(0, Math.min(10, newRate));
        gameStateData.timeControl.playerVotes.set(playerId, clampedRate);
        context.incrementVoteUpdateCounter();

        if (timeRateDebounceTimer) {
            clearTimeout(timeRateDebounceTimer);
        }
        timeRateDebounceTimer = setTimeout(() => {
            sendTimeRateVote(newRate, 0);
            timeRateDebounceTimer = null;
        }, 300);
    }

    function cleanup(): void {
        if (timeRateDebounceTimer) {
            clearTimeout(timeRateDebounceTimer);
            timeRateDebounceTimer = null;
        }
        if (pendingTimeRateRequest) {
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
