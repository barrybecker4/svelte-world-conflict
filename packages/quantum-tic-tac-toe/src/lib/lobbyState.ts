import type { OpenGameDisplay } from '#lib/OpenGamesManager.js';
import type { OpenGameInfo } from '#lib/game/types.js';
import {
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    mergeFetchedWithExisting,
    type LobbyGameSummary,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';

export function toOpenGameDisplay(g: OpenGameInfo): OpenGameDisplay {
    const players = g.players;
    const hostIdx = g.hostSlotIndex ?? 0;
    const hostPlayer = players?.find(p => p.slotIndex === hostIdx);
    const creatorName =
        hostPlayer?.name && !hostPlayer.isAI
            ? hostPlayer.name
            : (players?.find(p => p.name && !p.isAI)?.name ?? players?.find(p => p.name)?.name ?? '—');
    return {
        gameId: g.gameId,
        roomCode: g.roomCode,
        status: g.status,
        creator: creatorName,
        playerCount: g.playerCount ?? players?.filter(p => p.name).length ?? 0,
        maxPlayers: g.maxPlayers,
        createdAt: g.createdAt,
        players,
        hostSlotIndex: g.hostSlotIndex
    };
}

export function summaryToOpenGameDisplay(summary: LobbyGameSummary): OpenGameDisplay {
    const players = (summary.players as OpenGameDisplay['players']) ?? [];
    const rawHostIdx = (summary as LobbyGameSummary & { hostSlotIndex?: number }).hostSlotIndex ?? 0;
    const hostIdx: 0 | 1 = rawHostIdx === 1 ? 1 : 0;
    const hostPlayer = players?.find(p => p.slotIndex === hostIdx);
    const creatorName =
        hostPlayer?.name && !hostPlayer.isAI
            ? hostPlayer.name
            : (players?.find(p => p.name && !p.isAI)?.name ?? players?.find(p => p.name)?.name ?? '—');
    return {
        gameId: summary.gameId,
        roomCode: summary.roomCode,
        status: summary.status,
        creator: creatorName,
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        createdAt: summary.createdAt,
        players,
        hostSlotIndex: hostIdx
    };
}

export function createQuantumTttLobbyMergeOptions(): LobbyMergeOptions<OpenGameDisplay> {
    return {
        isStillInLobby: defaultIsPendingLobby,
        sortGames: games => [...games].sort((a, b) => b.createdAt - a.createdAt),
        summaryToGame: summaryToOpenGameDisplay,
        shouldKeepFetchedExtra: game => game.playerCount < game.maxPlayers,
        preserveOnUpdate: (prev, updated) => {
            const merged = defaultPreserveLobbySummaryFields(
                prev as OpenGameDisplay & LobbyGameSummary,
                updated as OpenGameDisplay & LobbyGameSummary
            ) as OpenGameDisplay;
            return {
                ...merged,
                hostSlotIndex: updated.hostSlotIndex ?? prev.hostSlotIndex,
                creator: updated.creator || prev.creator
            };
        }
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
