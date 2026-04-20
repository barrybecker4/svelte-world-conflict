import { get } from 'svelte/store';
import { page } from '$app/stores';
import { gameState, setCurrentPlayerId } from '$lib/stores/gameState';
import { loadGameCreator } from '$lib/client/stores/clientStorage';
import type { GameState, Company, GameEvent } from '$lib/game/types';

export interface ResolveGameAndPlayerIdResult {
    gameId: string | null;
    playerId: string | null;
    /** `?spectate=1` — read-only; no real player id (avoid creator / first-company fallback). */
    spectateMode: boolean;
}

function getPlayerIdFromCreatorStorage(gameId: string | null): string | null {
    if (typeof window === 'undefined' || !gameId) return null;
    const creatorInfo = loadGameCreator(gameId);
    if (!creatorInfo?.playerId) return null;
    setCurrentPlayerId(creatorInfo.playerId);
    return creatorInfo.playerId;
}

function getPlayerIdFromFirstCompany(gameStateData: GameState | null): string | null {
    if (!gameStateData) return null;
    const companies = gameStateData.companies;
    const values = Array.from(companies.values());
    const firstCompany = values[0];
    if (!firstCompany) return null;
    setCurrentPlayerId(firstCompany.founderId);
    return firstCompany.founderId;
}

export function resolveGameAndPlayerId(): ResolveGameAndPlayerIdResult {
    const pageStore = get(page);
    const gameId = pageStore.params.gameId || null;
    const spectateMode = pageStore.url.searchParams.get('spectate') === '1';
    if (spectateMode && gameId) {
        setCurrentPlayerId(null);
        return { gameId, playerId: null, spectateMode: true };
    }
    let playerId = getPlayerIdFromCreatorStorage(gameId);
    if (!playerId) {
        const state = get(gameState);
        playerId = getPlayerIdFromFirstCompany(state);
    }
    return { gameId, playerId, spectateMode: false };
}

export function getExistingBankruptcyEventIds(state: GameState | null, currentCompany: Company | null): string[] {
    if (!state?.eventLog || !currentCompany) return [];
    return state.eventLog
        .filter(
            (event: GameEvent) =>
                event.type === 'company_bankrupt' && event.companyId != null && event.companyId !== currentCompany.id
        )
        .map((event: GameEvent) => event.id);
}

export function getRequestedTimeRateFromState(gameStateData: GameState | null, playerId: string | null): number {
    if (!gameStateData || !playerId) return 1;
    const votes = gameStateData.timeControl.playerVotes;
    const vote = votes instanceof Map ? votes.get(playerId) : (votes as Record<string, number> | undefined)?.[playerId];
    return vote !== undefined ? vote : 1;
}
