/**
 * Pure lobby list reducers for WebSocket `lobbyUpdate` messages.
 *
 * Lifecycle convention (server routes):
 * - Game created (still in lobby) → lobbyGameCreated(summary)
 * - Join / leave while in lobby → lobbyGameUpdated(summary)
 * - Start, auto-start, or last player leaves → lobbyGameRemoved(gameId)
 *
 * Clients merge summaries immediately so join slots close for other viewers
 * without waiting for a KV list refetch.
 */

import type { LobbyGameSummary, LobbyPendingConfigurationFields, LobbyUpdateMessage } from '../protocol';

export type LobbyMergeOptions<T extends { gameId: string; status: string }> = {
    /** Whether a summary status should remain visible in the open-games list */
    isStillInLobby: (status: string) => boolean;
    sortGames: (games: T[]) => T[];
    /** Convert a WebSocket summary payload into the game's lobby row type */
    summaryToGame: (summary: LobbyGameSummary) => T;
    getGameId?: (game: T) => string;
    /** Merge a partial update onto the previous row (preserve omitted fields) */
    preserveOnUpdate?: (prev: T, updated: T) => T;
    /**
     * When refetching the open-games list, keep client rows missing from the fetch
     * (KV can lag behind WebSocket pushes).
     */
    shouldKeepFetchedExtra?: (game: T) => boolean;
};

export type ReduceLobbyResult<T> = { type: 'games'; games: T[] } | { type: 'fallback' };

function resolveGameId<T extends { gameId: string }>(game: T, getGameId?: (g: T) => string): string {
    return getGameId ? getGameId(game) : game.gameId;
}

function mergeLobbyPendingConfiguration<TConfig>(prev: TConfig, updated: TConfig): TConfig {
    const prevFields = prev as TConfig & LobbyPendingConfigurationFields;
    const updatedFields = updated as Partial<TConfig> & LobbyPendingConfigurationFields;
    return {
        ...prevFields,
        ...updatedFields,
        ...(updatedFields.playerSlots === undefined ? { playerSlots: prevFields.playerSlots } : {}),
        ...(updatedFields.settings === undefined ? { settings: prevFields.settings } : {})
    };
}

export function defaultPreserveLobbySummaryFields<
    TPlayers = unknown,
    TConfig = unknown,
    T extends LobbyGameSummary<TPlayers, TConfig> = LobbyGameSummary<TPlayers, TConfig>
>(prev: T, updated: T): T {
    const next = { ...prev, ...updated };
    if (updated.players === undefined) {
        next.players = prev.players;
    }
    if (updated.pendingConfiguration === undefined) {
        next.pendingConfiguration = prev.pendingConfiguration;
    } else if (prev.pendingConfiguration !== undefined && updated.pendingConfiguration !== null) {
        next.pendingConfiguration = mergeLobbyPendingConfiguration(
            prev.pendingConfiguration,
            updated.pendingConfiguration
        );
    }
    if (updated.playerCount === undefined) {
        next.playerCount = prev.playerCount;
    }
    if (updated.maxPlayers === undefined) {
        next.maxPlayers = prev.maxPlayers;
    }
    if (updated.roomCode === undefined) {
        next.roomCode = prev.roomCode;
    }
    return next;
}

export function sortLobbyGamesByCreatedAtDesc<T extends { createdAt: number }>(games: T[]): T[] {
    return [...games].sort((a, b) => b.createdAt - a.createdAt);
}

export function defaultIsPendingLobby(status: string): boolean {
    return status === 'PENDING';
}

export function defaultIsPendingOrPausedLobby(status: string): boolean {
    return status === 'PENDING' || status === 'PAUSED';
}

export function getOptimisticGameFromMessage(message?: LobbyUpdateMessage): LobbyGameSummary | undefined {
    if (!message || message.event !== 'gameCreated' || !message.game) {
        return undefined;
    }
    return message.game;
}

export function isGameCreatedMessage(message?: LobbyUpdateMessage | null): boolean {
    return getOptimisticGameFromMessage(message ?? undefined) !== undefined;
}

export function getGameUpdatedFromMessage(message?: LobbyUpdateMessage): LobbyGameSummary | undefined {
    if (!message || message.event !== 'gameUpdated' || !message.game) {
        return undefined;
    }
    return message.game;
}

export function getGameRemovedIdFromMessage(message?: LobbyUpdateMessage): string | undefined {
    if (!message || message.event !== 'gameRemoved' || !message.gameId) {
        return undefined;
    }
    return message.gameId;
}

export function mergeOptimisticIntoGames<T extends { gameId: string; status: string }>(
    currentGames: T[],
    optimisticSummary: LobbyGameSummary,
    options: LobbyMergeOptions<T>
): T[] {
    const optimistic = options.summaryToGame(optimisticSummary);
    const id = resolveGameId(optimistic, options.getGameId);
    if (currentGames.some(g => resolveGameId(g, options.getGameId) === id)) {
        return currentGames;
    }
    return options.sortGames([optimistic, ...currentGames]);
}

export function mergeGameUpdateIntoGames<T extends { gameId: string; status: string }>(
    currentGames: T[],
    updatedSummary: LobbyGameSummary,
    options: LobbyMergeOptions<T>
): T[] {
    if (!options.isStillInLobby(updatedSummary.status)) {
        return currentGames.filter(g => resolveGameId(g, options.getGameId) !== updatedSummary.gameId);
    }

    const updated = options.summaryToGame(updatedSummary);
    const idx = currentGames.findIndex(g => resolveGameId(g, options.getGameId) === updatedSummary.gameId);
    if (idx === -1) {
        return options.sortGames([updated, ...currentGames]);
    }

    const prev = currentGames[idx]!;
    const preserve =
        options.preserveOnUpdate ??
        ((prevRow: T, updatedRow: T) =>
            defaultPreserveLobbySummaryFields(
                prevRow as T & LobbyGameSummary,
                updatedRow as T & LobbyGameSummary
            ) as T);
    const copy = [...currentGames];
    copy[idx] = preserve(prev, updated);
    return options.sortGames(copy);
}

export type MergeFetchedOptions<T extends { gameId: string }> = {
    sortGames: (games: T[]) => T[];
    getGameId?: (game: T) => string;
    shouldKeepFetchedExtra?: (game: T) => boolean;
};

export function mergeFetchedWithExisting<T extends { gameId: string }>(
    current: T[],
    fetched: T[],
    options: MergeFetchedOptions<T>
): T[] {
    if (!current.length) {
        return options.sortGames(fetched);
    }
    const fetchedIds = new Set(fetched.map(g => resolveGameId(g, options.getGameId)));
    const shouldKeep = options.shouldKeepFetchedExtra ?? (() => false);
    const extra = current.filter(g => !fetchedIds.has(resolveGameId(g, options.getGameId)) && shouldKeep(g));
    return options.sortGames([...fetched, ...extra]);
}

export function reduceLobbyGames<T extends { gameId: string; status: string }>(
    current: T[],
    message: LobbyUpdateMessage | undefined,
    options: LobbyMergeOptions<T>
): ReduceLobbyResult<T> {
    if (!message) {
        return { type: 'fallback' };
    }

    const optimistic = getOptimisticGameFromMessage(message);
    if (optimistic) {
        return {
            type: 'games',
            games: mergeOptimisticIntoGames(current, optimistic, options)
        };
    }

    const removedId = getGameRemovedIdFromMessage(message);
    if (removedId) {
        return {
            type: 'games',
            games: current.filter(g => resolveGameId(g, options.getGameId) !== removedId)
        };
    }

    const updated = getGameUpdatedFromMessage(message);
    if (updated) {
        return {
            type: 'games',
            games: mergeGameUpdateIntoGames(current, updated, options)
        };
    }

    return { type: 'fallback' };
}
