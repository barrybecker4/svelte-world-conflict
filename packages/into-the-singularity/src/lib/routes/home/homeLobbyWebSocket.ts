import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { reduceLobbyGames } from 'multiplayer-framework/shared';
import type { LobbyGameRow } from 'shared-ui';
import type { LobbyGame } from '#lib/routes/home/lobbyState.js';
import { createItsLobbyMergeOptions, isGameCreatedMessage } from '#lib/routes/home/lobbyState.js';

export { isGameCreatedMessage };

export function reduceLobbyGamesAfterWebSocketMessage(
    currentGames: LobbyGame[],
    message: LobbyUpdateMessage | null | undefined
): LobbyGame[] {
    const result = reduceLobbyGames(currentGames, message ?? undefined, createItsLobbyMergeOptions());
    return result.type === 'games' ? result.games : currentGames;
}

export function asLobbyGamesForSharedUi(games: LobbyGame[]): LobbyGameRow[] {
    return games.map(game => ({
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: game.status,
        playerCount: game.playerCount,
        maxPlayers: game.maxPlayers,
        createdAt: game.createdAt,
        pendingConfiguration: game.pendingConfiguration as Record<string, unknown> | undefined,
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
