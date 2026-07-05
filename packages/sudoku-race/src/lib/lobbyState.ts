import type { OpenGameDisplay } from '$lib/OpenGamesManager';
import type { OpenGameInfo } from '$lib/game/types';
import { STALE_GAME_TIMEOUT_MS } from '$lib/game/constants';
import {
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    mergeFetchedWithExisting,
    type LobbyGameSummary,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';

function isFreshLobbyGame(game: OpenGameDisplay): boolean {
    return Date.now() - game.createdAt < STALE_GAME_TIMEOUT_MS;
}

function shouldKeepLobbyRow(game: OpenGameDisplay): boolean {
    return game.playerCount < game.maxPlayers && isFreshLobbyGame(game);
}

function sortFreshLobbyGames(games: OpenGameDisplay[]): OpenGameDisplay[] {
    return [...games].filter(isFreshLobbyGame).sort((a, b) => b.createdAt - a.createdAt);
}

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
        sortGames: sortFreshLobbyGames,
        summaryToGame: summaryToOpenGameDisplay,
        shouldKeepFetchedExtra: shouldKeepLobbyRow,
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
        sortGames: sortFreshLobbyGames,
        shouldKeepFetchedExtra: shouldKeepLobbyRow
    });
}
