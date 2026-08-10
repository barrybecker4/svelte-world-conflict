import {
    apiRowToSlotConfigLobbyGame,
    createSlotConfigLobbyMergeOptions,
    maxPlayersFromSlotConfig,
    mergeFetchedWithExisting,
    summaryToSlotConfigLobbyGame,
    type LobbyMergeOptions,
    type SlotConfigLobbyGame
} from 'multiplayer-framework/shared';

export type TankLobbyGame = SlotConfigLobbyGame;

export const maxPlayersFromSlots = maxPlayersFromSlotConfig;
export const summaryToTankLobbyGame = summaryToSlotConfigLobbyGame;
export const apiRowToTankLobbyGame = apiRowToSlotConfigLobbyGame;

export function sortTankLobbyGames(games: TankLobbyGame[]): TankLobbyGame[] {
    return [...games].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function createTankLobbyMergeOptions(): LobbyMergeOptions<TankLobbyGame> {
    return createSlotConfigLobbyMergeOptions();
}

export function mergeFetchedTankGamesWithExisting(current: TankLobbyGame[], fetched: TankLobbyGame[]): TankLobbyGame[] {
    return mergeFetchedWithExisting(current, fetched, createTankLobbyMergeOptions());
}
