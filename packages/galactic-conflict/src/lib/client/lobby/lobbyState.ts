import {
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    mergeFetchedWithExisting,
    type LobbyGameSummary,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';

export type GalacticLobbyGame = {
    gameId: string;
    roomCode?: string;
    status: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    players: Array<{ slotIndex: number; name: string }>;
    playerSlots: Array<{ type: string; slotIndex: number; name?: string }>;
    settings?: Record<string, unknown>;
    creator?: string;
    pendingConfiguration?: Record<string, unknown>;
    gameType?: string;
    timeRemaining?: number;
};

export function summaryToGalacticLobbyGame(summary: LobbyGameSummary): GalacticLobbyGame {
    const pending = summary.pendingConfiguration as { playerSlots?: unknown[]; settings?: unknown } | undefined;
    return {
        gameId: summary.gameId,
        roomCode: summary.roomCode,
        status: summary.status,
        createdAt: summary.createdAt,
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        players: (summary.players as GalacticLobbyGame['players']) ?? [],
        playerSlots: (pending?.playerSlots as GalacticLobbyGame['playerSlots']) ?? [],
        settings: pending?.settings as Record<string, unknown> | undefined
    };
}

function sortGalacticLobbyGames(games: GalacticLobbyGame[]): GalacticLobbyGame[] {
    const now = Date.now();
    return [...games].sort((a, b) => {
        const durationA = now - (a.createdAt || 0);
        const durationB = now - (b.createdAt || 0);
        return durationA - durationB;
    });
}

export function createGalacticLobbyMergeOptions(): LobbyMergeOptions<GalacticLobbyGame> {
    return {
        isStillInLobby: defaultIsPendingLobby,
        sortGames: sortGalacticLobbyGames,
        summaryToGame: summaryToGalacticLobbyGame,
        shouldKeepFetchedExtra: game => game.status === 'PENDING',
        preserveOnUpdate: (prev, updated) =>
            defaultPreserveLobbySummaryFields(
                prev as GalacticLobbyGame & LobbyGameSummary,
                updated as GalacticLobbyGame & LobbyGameSummary
            ) as GalacticLobbyGame
    };
}

export function mergeFetchedGalacticGamesWithExisting(
    current: GalacticLobbyGame[],
    fetched: GalacticLobbyGame[]
): GalacticLobbyGame[] {
    return mergeFetchedWithExisting(current, fetched, createGalacticLobbyMergeOptions());
}

export function apiRowToGalacticLobbyGame(row: Record<string, unknown>): GalacticLobbyGame {
    const players = (row.players as GalacticLobbyGame['players']) ?? [];
    const pending = row.pendingConfiguration as
        | { playerSlots?: GalacticLobbyGame['playerSlots']; settings?: Record<string, unknown> }
        | undefined;
    const playerSlots =
        (row.playerSlots as GalacticLobbyGame['playerSlots']) ?? pending?.playerSlots ?? [];
    const human = players.find(p => p.name);
    return {
        gameId: String(row.gameId),
        roomCode: typeof row.roomCode === 'string' ? row.roomCode : undefined,
        status: String(row.status ?? 'PENDING'),
        createdAt: Number(row.createdAt ?? 0),
        playerCount: players.length,
        maxPlayers: playerSlots.filter(s => s.type !== 'Disabled' && s.type !== 'Off').length || players.length,
        players,
        playerSlots,
        settings: (row.settings as Record<string, unknown> | undefined) ?? pending?.settings,
        creator: human?.name ?? players[0]?.name
    };
}
