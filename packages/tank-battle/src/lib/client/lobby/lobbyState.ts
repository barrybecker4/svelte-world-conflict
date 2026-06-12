import {
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    mergeFetchedWithExisting,
    type LobbyGameSummary,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';

export type TankLobbyGame = {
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

export function summaryToTankLobbyGame(summary: LobbyGameSummary): TankLobbyGame {
    const pending = summary.pendingConfiguration as TankLobbyGame['pendingConfiguration'];
    return {
        gameId: summary.gameId,
        status: summary.status,
        createdAt: summary.createdAt,
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        players: (summary.players as TankLobbyGame['players']) ?? [],
        playerSlots: (pending?.playerSlots as TankLobbyGame['playerSlots']) ?? [],
        pendingConfiguration: pending
    };
}

function sortTankLobbyGames(games: TankLobbyGame[]): TankLobbyGame[] {
    const now = Date.now();
    return [...games].sort((a, b) => now - (a.createdAt || 0) - (now - (b.createdAt || 0)));
}

export function createTankLobbyMergeOptions(): LobbyMergeOptions<TankLobbyGame> {
    return {
        isStillInLobby: defaultIsPendingLobby,
        sortGames: sortTankLobbyGames,
        summaryToGame: summaryToTankLobbyGame,
        shouldKeepFetchedExtra: game => game.status === 'PENDING',
        preserveOnUpdate: (prev, updated) =>
            defaultPreserveLobbySummaryFields(
                prev as TankLobbyGame & LobbyGameSummary,
                updated as TankLobbyGame & LobbyGameSummary
            ) as TankLobbyGame
    };
}

export function mergeFetchedTankGamesWithExisting(
    current: TankLobbyGame[],
    fetched: TankLobbyGame[]
): TankLobbyGame[] {
    return mergeFetchedWithExisting(current, fetched, createTankLobbyMergeOptions());
}

export function apiRowToTankLobbyGame(row: Record<string, unknown>): TankLobbyGame {
    const players = (row.players as TankLobbyGame['players']) ?? [];
    const pending = row.pendingConfiguration as TankLobbyGame['pendingConfiguration'];
    const playerSlots = (pending?.playerSlots as TankLobbyGame['playerSlots']) ?? [];
    return {
        gameId: String(row.gameId),
        status: String(row.status ?? 'PENDING'),
        createdAt: Number(row.createdAt ?? 0),
        playerCount: players.length,
        maxPlayers: playerSlots.filter(s => s.type !== 'Disabled').length || players.length,
        players,
        playerSlots,
        pendingConfiguration: pending
    };
}
