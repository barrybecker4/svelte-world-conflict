import {
    apiRowToSlotConfigLobbyGame,
    createSlotConfigLobbyMergeOptions,
    mergeFetchedWithExisting,
    type LobbyMergeOptions,
    type SlotConfigLobbyGame
} from 'multiplayer-framework/shared';

export type WarfrontLobbyGame = SlotConfigLobbyGame;

export const apiRowToWarfrontLobbyGame = apiRowToSlotConfigLobbyGame;

export function createWarfrontLobbyMergeOptions(): LobbyMergeOptions<WarfrontLobbyGame> {
    return createSlotConfigLobbyMergeOptions();
}

export function mergeFetchedWarfrontGamesWithExisting(
    current: WarfrontLobbyGame[],
    fetched: WarfrontLobbyGame[]
): WarfrontLobbyGame[] {
    return mergeFetchedWithExisting(current, fetched, createWarfrontLobbyMergeOptions());
}
