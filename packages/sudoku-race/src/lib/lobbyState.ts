import type { OpenGameDisplay } from '$lib/OpenGamesManager';
import type { OpenGameInfo } from '$lib/game/types';
import {
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    mergeFetchedWithExisting,
    type LobbyGameSummary,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';

export function toOpenGameDisplay(g: OpenGameInfo): OpenGameDisplay {
    return {
        gameId: g.gameId,
        status: g.status,
        creator: g.players?.[0]?.name ?? '—',
        playerCount: g.playerCount ?? g.players?.filter(p => p.name).length ?? 0,
        maxPlayers: g.maxPlayers,
        createdAt: g.createdAt,
        playMode: g.playMode,
        difficulty: g.difficulty,
        gridSize: g.gridSize,
        allowValidation: g.allowValidation,
        allowPencilMarks: g.allowPencilMarks,
        players: g.players
    };
}

export function summaryToOpenGameDisplay(summary: LobbyGameSummary): OpenGameDisplay {
    const players = (summary.players as OpenGameDisplay['players']) ?? [];
    return {
        gameId: summary.gameId,
        status: summary.status,
        creator: players[0]?.name ?? '—',
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        createdAt: summary.createdAt,
        players
    };
}

export function createSudokuLobbyMergeOptions(): LobbyMergeOptions<OpenGameDisplay> {
    return {
        isStillInLobby: defaultIsPendingLobby,
        sortGames: games => [...games].sort((a, b) => b.createdAt - a.createdAt),
        summaryToGame: summaryToOpenGameDisplay,
        shouldKeepFetchedExtra: game => game.playerCount < game.maxPlayers,
        preserveOnUpdate: (prev, updated) =>
            defaultPreserveLobbySummaryFields(
                prev as OpenGameDisplay & LobbyGameSummary,
                updated as OpenGameDisplay & LobbyGameSummary
            ) as OpenGameDisplay
    };
}

export function mergeFetchedOpenGamesWithExisting(
    current: OpenGameDisplay[],
    fetched: OpenGameDisplay[]
): OpenGameDisplay[] {
    return mergeFetchedWithExisting(current, fetched, {
        sortGames: games => [...games].sort((a, b) => b.createdAt - a.createdAt),
        shouldKeepFetchedExtra: game => game.playerCount < game.maxPlayers
    });
}
