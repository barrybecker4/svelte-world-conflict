import {
    apiRowToSlotConfigLobbyGame,
    createSlotConfigLobbyMergeOptions,
    maxPlayersFromSlotConfig,
    mergeFetchedWithExisting,
    summaryToSlotConfigLobbyGame,
    type LobbyMergeOptions,
    type SlotConfigLobbyGame
} from 'multiplayer-framework/shared';

export type WarfrontLobbyGame = SlotConfigLobbyGame;

export const maxPlayersFromSlots = maxPlayersFromSlotConfig;
export const summaryToWarfrontLobbyGame = summaryToSlotConfigLobbyGame;
export const apiRowToWarfrontLobbyGame = apiRowToSlotConfigLobbyGame;

export function sortWarfrontLobbyGames(games: WarfrontLobbyGame[]): WarfrontLobbyGame[] {
    return [...games].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function createWarfrontLobbyMergeOptions(): LobbyMergeOptions<WarfrontLobbyGame> {
    return createSlotConfigLobbyMergeOptions();
}

export function mergeFetchedWarfrontGamesWithExisting(
    current: WarfrontLobbyGame[],
    fetched: WarfrontLobbyGame[]
): WarfrontLobbyGame[] {
    return mergeFetchedWithExisting(current, fetched, createWarfrontLobbyMergeOptions());
}
