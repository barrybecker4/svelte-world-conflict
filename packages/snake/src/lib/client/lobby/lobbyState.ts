import {
    apiRowToSlotConfigLobbyGame,
    createSlotConfigLobbyMergeOptions,
    mergeFetchedWithExisting,
    type LobbyMergeOptions,
    type SlotConfigLobbyGame
} from 'multiplayer-framework/shared';

export type SnakeLobbyGame = SlotConfigLobbyGame;

export const apiRowToSnakeLobbyGame = apiRowToSlotConfigLobbyGame;

export function createSnakeLobbyMergeOptions(): LobbyMergeOptions<SnakeLobbyGame> {
    return createSlotConfigLobbyMergeOptions();
}

export function mergeFetchedSnakeGamesWithExisting(
    current: SnakeLobbyGame[],
    fetched: SnakeLobbyGame[]
): SnakeLobbyGame[] {
    return mergeFetchedWithExisting(current, fetched, createSnakeLobbyMergeOptions());
}
