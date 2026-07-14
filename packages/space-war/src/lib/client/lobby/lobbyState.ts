import {
    apiRowToSlotConfigLobbyGame,
    createSlotConfigLobbyMergeOptions,
    maxPlayersFromSlotConfig,
    mergeFetchedWithExisting,
    summaryToSlotConfigLobbyGame,
    type LobbyMergeOptions,
    type SlotConfigLobbyGame
} from 'multiplayer-framework/shared';

export type SpaceWarLobbyGame = SlotConfigLobbyGame;

export const maxPlayersFromSlots = maxPlayersFromSlotConfig;
export const summaryToSpaceWarLobbyGame = summaryToSlotConfigLobbyGame;
export const apiRowToSpaceWarLobbyGame = apiRowToSlotConfigLobbyGame;

export function sortSpaceWarLobbyGames(games: SpaceWarLobbyGame[]): SpaceWarLobbyGame[] {
    return [...games].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function createSpaceWarLobbyMergeOptions(): LobbyMergeOptions<SpaceWarLobbyGame> {
    return createSlotConfigLobbyMergeOptions();
}

export function mergeFetchedSpaceWarGamesWithExisting(
    current: SpaceWarLobbyGame[],
    fetched: SpaceWarLobbyGame[]
): SpaceWarLobbyGame[] {
    return mergeFetchedWithExisting(current, fetched, createSpaceWarLobbyMergeOptions());
}
