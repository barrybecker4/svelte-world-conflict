import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { OpenGame } from '#lib/client/gameController/GameApiClient.js';
import {
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    mergeFetchedWithExisting,
    type LobbyGameSummary,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';

export function summaryToOpenGame(summary: LobbyGameSummary & { gameType?: string }): OpenGame {
    const players = (summary.players as OpenGame['players']) ?? [];
    const human = players.find(p => !(p as { isAI?: boolean }).isAI);
    const now = Date.now();
    return {
        gameId: summary.gameId,
        roomCode: summary.roomCode,
        status: summary.status,
        creator: human?.name ?? players[0]?.name ?? 'Unknown',
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        createdAt: summary.createdAt,
        gameType: summary.gameType ?? 'MULTIPLAYER',
        timeRemaining: Math.max(0, GAME_CONSTANTS.STALE_GAME_TIMEOUT_MS - (now - summary.createdAt)),
        pendingConfiguration: summary.pendingConfiguration as OpenGame['pendingConfiguration'],
        players
    };
}

function sortOpenGames(games: OpenGame[]): OpenGame[] {
    const now = Date.now();
    return [...games].sort((a, b) => {
        const durationA = now - (a.createdAt || 0);
        const durationB = now - (b.createdAt || 0);
        return durationA - durationB;
    });
}

function preserveOpenGame(prev: OpenGame, updated: OpenGame): OpenGame {
    const merged = defaultPreserveLobbySummaryFields(
        prev as OpenGame & LobbyGameSummary,
        updated as OpenGame & LobbyGameSummary
    ) as OpenGame;
    return {
        ...merged,
        gameType: updated.gameType || prev.gameType,
        timeRemaining: updated.timeRemaining ?? prev.timeRemaining,
        creator: updated.creator || prev.creator
    };
}

export function createWorldConflictLobbyMergeOptions(): LobbyMergeOptions<OpenGame> {
    return {
        isStillInLobby: defaultIsPendingLobby,
        sortGames: sortOpenGames,
        summaryToGame: summaryToOpenGame,
        shouldKeepFetchedExtra: game => game.playerCount < game.maxPlayers,
        preserveOnUpdate: preserveOpenGame
    };
}

export function mergeFetchedOpenGamesWithExisting(current: OpenGame[], fetched: OpenGame[]): OpenGame[] {
    return mergeFetchedWithExisting(current, fetched, {
        sortGames: sortOpenGames,
        shouldKeepFetchedExtra: game => game.playerCount < game.maxPlayers
    });
}
