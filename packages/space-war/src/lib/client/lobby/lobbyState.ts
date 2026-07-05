import {
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    mergeFetchedWithExisting,
    type LobbyGameSummary,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';

export type SpaceWarLobbyGame = {
    gameId: string;
    status: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    players: Array<{ slotIndex: number; name: string }>;
    playerSlots: Array<{ type: string; slotIndex: number; name?: string }>;
    pendingConfiguration?: {
        playerSlots?: Array<{ slotIndex: number; type: string; name?: string }>;
        settings?: { mapId?: string };
    };
};

function parseLobbyParticipants(
    players: unknown,
    pendingConfiguration: unknown
): Pick<SpaceWarLobbyGame, 'players' | 'playerSlots' | 'pendingConfiguration'> {
    const pending = pendingConfiguration as SpaceWarLobbyGame['pendingConfiguration'];
    return {
        players: (players as SpaceWarLobbyGame['players']) ?? [],
        playerSlots: (pending?.playerSlots as SpaceWarLobbyGame['playerSlots']) ?? [],
        pendingConfiguration: pending
    };
}

export function maxPlayersFromSlots(
    playerSlots: SpaceWarLobbyGame['playerSlots'],
    playerCount: number
): number {
    if (!playerSlots.length) return playerCount;
    const enabled = playerSlots.filter(s => s.type !== 'Disabled');
    if (enabled.length === 0) return playerCount;
    return Math.max(...enabled.map(s => s.slotIndex)) + 1;
}

export function summaryToSpaceWarLobbyGame(summary: LobbyGameSummary): SpaceWarLobbyGame {
    const { players, playerSlots, pendingConfiguration } = parseLobbyParticipants(
        summary.players,
        summary.pendingConfiguration
    );
    return {
        gameId: summary.gameId,
        status: summary.status,
        createdAt: summary.createdAt,
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        players,
        playerSlots,
        pendingConfiguration
    };
}

export function sortSpaceWarLobbyGames(games: SpaceWarLobbyGame[]): SpaceWarLobbyGame[] {
    return [...games].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function createSpaceWarLobbyMergeOptions(): LobbyMergeOptions<SpaceWarLobbyGame> {
    return {
        isStillInLobby: defaultIsPendingLobby,
        sortGames: sortSpaceWarLobbyGames,
        summaryToGame: summaryToSpaceWarLobbyGame,
        shouldKeepFetchedExtra: game => game.status === 'PENDING',
        preserveOnUpdate: (prev, updated) =>
            defaultPreserveLobbySummaryFields(
                prev as SpaceWarLobbyGame & LobbyGameSummary,
                updated as SpaceWarLobbyGame & LobbyGameSummary
            ) as SpaceWarLobbyGame
    };
}

export function mergeFetchedSpaceWarGamesWithExisting(
    current: SpaceWarLobbyGame[],
    fetched: SpaceWarLobbyGame[]
): SpaceWarLobbyGame[] {
    return mergeFetchedWithExisting(current, fetched, createSpaceWarLobbyMergeOptions());
}

export function apiRowToSpaceWarLobbyGame(row: Record<string, unknown>): SpaceWarLobbyGame {
    const { players, playerSlots, pendingConfiguration } = parseLobbyParticipants(
        row.players,
        row.pendingConfiguration
    );
    return {
        gameId: String(row.gameId),
        status: String(row.status ?? 'PENDING'),
        createdAt: Number(row.createdAt ?? 0),
        playerCount: players.length,
        maxPlayers: maxPlayersFromSlots(playerSlots, players.length),
        players,
        playerSlots,
        pendingConfiguration
    };
}
