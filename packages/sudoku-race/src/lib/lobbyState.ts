import type { OpenGameDisplay } from '#lib/OpenGamesManager.js';
import type { OpenGameInfo } from '#lib/game/types.js';
import { STALE_GAME_TIMEOUT_MS } from '#lib/game/constants.js';
import {
    createDefaultPendingLobbyMergeOptions,
    mergeFetchedNamedSeatOpenGamesWithExisting,
    summaryToNamedSeatLobbyRow,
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
        roomCode: g.roomCode,
        status: g.status,
        hostSlotIndex: g.hostSlotIndex,
        creator: g.players?.find(p => p.slotIndex === (g.hostSlotIndex ?? 0))?.name || '—',
        playerCount: g.playerCount ?? g.players?.filter(p => p.name).length ?? 0,
        maxPlayers: g.maxPlayers,
        createdAt: g.createdAt,
        playMode: g.playMode,
        difficulty: g.difficulty,
        gridSize: g.gridSize,
        allowValidation: g.allowValidation,
        showValidationReasons: g.showValidationReasons,
        allowPencilMarks: g.allowPencilMarks,
        allowCellNotes: g.allowCellNotes,
        mistakeLimit: g.mistakeLimit,
        players: g.players
    };
}

export function summaryToOpenGameDisplay(summary: Parameters<typeof summaryToNamedSeatLobbyRow>[0]): OpenGameDisplay {
    return { ...summaryToNamedSeatLobbyRow(summary), roomCode: summary.roomCode };
}

export function createSudokuLobbyMergeOptions(): LobbyMergeOptions<OpenGameDisplay> {
    return createDefaultPendingLobbyMergeOptions({
        summaryToGame: summaryToOpenGameDisplay,
        sortGames: sortFreshLobbyGames,
        shouldKeepFetchedExtra: shouldKeepLobbyRow
    });
}

export function mergeFetchedOpenGamesWithExisting(
    current: OpenGameDisplay[],
    fetched: OpenGameDisplay[]
): OpenGameDisplay[] {
    return mergeFetchedNamedSeatOpenGamesWithExisting(current, fetched, {
        sortGames: sortFreshLobbyGames,
        shouldKeepFetchedExtra: shouldKeepLobbyRow
    });
}
