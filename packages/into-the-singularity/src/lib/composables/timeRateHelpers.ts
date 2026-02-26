import { get } from 'svelte/store';
import { gameState } from '$lib/stores/gameState';
import { updateGameState } from '$lib/stores/gameState';
import type { GameState, PlayerRecord } from '$lib/game/types';

export const MIN_TIME_RATE = 0;
export const MAX_TIME_RATE = 10;

export function clampTimeRate(rate: number): number {
    return Math.max(MIN_TIME_RATE, Math.min(MAX_TIME_RATE, rate));
}

export function getHumanPlayerIds(
    gameStateData: GameState,
    players: PlayerRecord[]
): Set<string> {
    const humanPlayerIds = new Set<string>();
    const voteEntries = gameStateData.timeControl.playerVotes.entries();
    for (const [voterId] of voteEntries) {
        humanPlayerIds.add(voterId);
    }
    if (players.length === 0) return humanPlayerIds;
    const aiPlayerIds = players.filter((player) => player.isAI).map((player) => player.playerId);
    const aiSet = new Set(aiPlayerIds);
    for (const aiId of aiSet) {
        humanPlayerIds.delete(aiId);
    }
    return humanPlayerIds;
}

export interface TimeRateContextForRetry {
    getPlayerId: () => string | null;
    incrementVoteUpdateCounter: () => void;
}

export async function syncLocalVoteBeforeRetry(
    gameId: string,
    context: TimeRateContextForRetry,
    rate: number
): Promise<void> {
    try {
        const gameResponse = await fetch(`/api/game/${gameId}`);
        if (!gameResponse.ok) return;
        const gameData = (await gameResponse.json()) as { gameState?: unknown };
        if (!gameData.gameState) return;
        const playerId = context.getPlayerId();
        updateGameState(
            gameData.gameState as Parameters<typeof updateGameState>[0],
            playerId
        );
        const state = get(gameState);
        if (!state || !playerId) return;
        const clampedRate = clampTimeRate(rate);
        state.timeControl.playerVotes.set(playerId, clampedRate);
        context.incrementVoteUpdateCounter();
    } catch {
        // ignore
    }
}
