import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import type { LobbyGame } from '$lib/routes/home/lobbyState';
import {
    mergeGameUpdateIntoGames,
    mergeOptimisticIntoGames,
    getGameRemovedIdFromMessage,
    getGameUpdatedFromMessage,
    getOptimisticGameFromMessage
} from '$lib/routes/home/lobbyState';

export { isGameCreatedMessage } from '$lib/routes/home/lobbyState';

type SharedUiLobbyGame = {
    gameId: string;
    status: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: { slotIndex: number; name: string }[];
    /** Required for GameCard join buttons (open slot indices). List API includes this; do not strip. */
    pendingConfiguration?: unknown;
};

export function reduceLobbyGamesAfterWebSocketMessage(
    currentGames: LobbyGame[],
    message: LobbyUpdateMessage | null | undefined
): LobbyGame[] {
    const optimisticGame = getOptimisticGameFromMessage(message ?? undefined);
    if (optimisticGame) {
        return mergeOptimisticIntoGames(currentGames, optimisticGame);
    }
    const removedId = getGameRemovedIdFromMessage(message ?? undefined);
    if (removedId) {
        return currentGames.filter(g => g.gameId !== removedId);
    }
    const updatedGame = getGameUpdatedFromMessage(message ?? undefined);
    if (updatedGame) {
        return mergeGameUpdateIntoGames(currentGames, updatedGame);
    }
    return currentGames;
}

export function asLobbyGamesForSharedUi(games: LobbyGame[]): SharedUiLobbyGame[] {
    return games.map(game => ({
        gameId: game.gameId,
        status: game.status,
        playerCount: game.playerCount,
        maxPlayers: game.maxPlayers,
        createdAt: game.createdAt,
        pendingConfiguration: game.pendingConfiguration,
        players: Array.isArray(game.players)
            ? game.players
                  .filter(
                      (player): player is { slotIndex: number; name: string } =>
                          typeof player === 'object' &&
                          player !== null &&
                          typeof (player as { slotIndex?: unknown }).slotIndex === 'number' &&
                          typeof (player as { name?: unknown }).name === 'string'
                  )
                  .map(player => ({ slotIndex: player.slotIndex, name: player.name }))
            : undefined
    }));
}
