import {
    apiRowToSlotConfigLobbyGame,
    createSlotConfigLobbyMergeOptions,
    maxPlayersFromSlotConfig,
    mergeFetchedWithExisting,
    summaryToSlotConfigLobbyGame,
    type LobbyMergeOptions,
    type SlotConfigLobbyGame
} from 'multiplayer-framework/shared';

export type SplashLobbyGame = SlotConfigLobbyGame;

export const maxPlayersFromSlots = maxPlayersFromSlotConfig;
export const summaryToSplashLobbyGame = summaryToSlotConfigLobbyGame;
export const apiRowToSplashLobbyGame = apiRowToSlotConfigLobbyGame;

export function sortSplashLobbyGames(games: SplashLobbyGame[]): SplashLobbyGame[] {
    return [...games].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function createSplashLobbyMergeOptions(): LobbyMergeOptions<SplashLobbyGame> {
    return createSlotConfigLobbyMergeOptions();
}

export function mergeFetchedSplashGamesWithExisting(
    current: SplashLobbyGame[],
    fetched: SplashLobbyGame[]
): SplashLobbyGame[] {
    return mergeFetchedWithExisting(current, fetched, createSplashLobbyMergeOptions());
}
