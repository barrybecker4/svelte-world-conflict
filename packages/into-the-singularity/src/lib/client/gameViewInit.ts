import { get } from 'svelte/store';
import { page } from '$app/stores';
import { gameState, setCurrentPlayerId } from '$lib/stores/gameState';
import { loadGameCreator } from '$lib/client/stores/clientStorage';
import type { GameState } from '$lib/game/types';

export interface ResolveGameAndPlayerIdResult {
    gameId: string | null;
    playerId: string | null;
}

/**
 * Resolve gameId from route and playerId from localStorage or first company.
 */
export function resolveGameAndPlayerId(): ResolveGameAndPlayerIdResult {
    const gameId = get(page).params.gameId || null;

    let playerId: string | null = null;
    if (typeof window !== 'undefined' && gameId) {
        const creatorInfo = loadGameCreator(gameId);
        if (creatorInfo?.playerId) {
            playerId = creatorInfo.playerId;
            setCurrentPlayerId(playerId);
        }
    }

    if (!playerId) {
        const gameStateData = get(gameState);
        if (gameStateData) {
            const firstCompany = Array.from(gameStateData.companies.values())[0];
            if (firstCompany) {
                playerId = firstCompany.founderId;
                setCurrentPlayerId(playerId);
            }
        }
    }

    return { gameId, playerId };
}

/**
 * Get requested time rate from game state for a player (for initial sync after load).
 */
export function getRequestedTimeRateFromState(
    gameStateData: GameState | null,
    playerId: string | null
): number {
    if (!gameStateData || !playerId) return 1;
    const vote = gameStateData.timeControl.playerVotes.get(playerId);
    return vote !== undefined ? vote : 1;
}
