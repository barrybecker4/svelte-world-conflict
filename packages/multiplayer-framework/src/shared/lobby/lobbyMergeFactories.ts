/**
 * Shared factories for common lobby merge-option patterns.
 * Games keep display mapping (`toOpenGameDisplay`); merge wiring lives here.
 */

import type { LobbyGameSummary } from '../protocol';
import { getHostSlotIndex } from '../pending/seats';
import {
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    mergeFetchedWithExisting,
    sortLobbyGamesByCreatedAtDesc,
    type LobbyMergeOptions,
    type MergeFetchedOptions
} from './lobbyState';

/** Minimal named-seat open-game row used by merge helpers. */
export type NamedSeatLobbyRow = {
    gameId: string;
    status: string;
    hostSlotIndex?: number;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players: Array<{ slotIndex: number; name: string }>;
};

export function summaryToNamedSeatLobbyRow(summary: LobbyGameSummary): NamedSeatLobbyRow {
    const players = (summary.players as NamedSeatLobbyRow['players']) ?? [];
    return {
        gameId: summary.gameId,
        status: summary.status,
        hostSlotIndex: summary.hostSlotIndex,
        creator: players.find(p => p.slotIndex === (summary.hostSlotIndex ?? 0))?.name || '—',
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        createdAt: summary.createdAt,
        players
    };
}

export function createDefaultPendingLobbyMergeOptions<
    T extends { gameId: string; status: string; playerCount: number; maxPlayers: number; createdAt: number }
>(options: {
    summaryToGame: (summary: LobbyGameSummary) => T;
    shouldKeepFetchedExtra?: (game: T) => boolean;
    sortGames?: (games: T[]) => T[];
    isStillInLobby?: (status: string) => boolean;
}): LobbyMergeOptions<T> {
    return {
        isStillInLobby: options.isStillInLobby ?? defaultIsPendingLobby,
        sortGames: options.sortGames ?? sortLobbyGamesByCreatedAtDesc,
        summaryToGame: options.summaryToGame,
        shouldKeepFetchedExtra: options.shouldKeepFetchedExtra ?? ((game: T) => game.playerCount < game.maxPlayers),
        preserveOnUpdate: (prev, updated) =>
            defaultPreserveLobbySummaryFields(prev as T & LobbyGameSummary, updated as T & LobbyGameSummary) as T
    };
}

export function mergeFetchedNamedSeatOpenGamesWithExisting<
    T extends { gameId: string; playerCount: number; maxPlayers: number; createdAt: number }
>(current: T[], fetched: T[], options?: Pick<MergeFetchedOptions<T>, 'shouldKeepFetchedExtra' | 'sortGames'>): T[] {
    return mergeFetchedWithExisting(current, fetched, {
        sortGames: options?.sortGames ?? sortLobbyGamesByCreatedAtDesc,
        shouldKeepFetchedExtra: options?.shouldKeepFetchedExtra ?? ((game: T) => game.playerCount < game.maxPlayers)
    });
}

/** Realtime games with pending slot-config (tank-battle / space-war / web-hockey / snake). */
export type SlotConfigLobbyGame = {
    gameId: string;
    status: string;
    hostSlotIndex?: number;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    players: Array<{ slotIndex: number; name: string; isAI?: boolean }>;
    playerSlots: Array<{ type: string; slotIndex: number; name?: string }>;
    pendingConfiguration?: {
        hostSlotIndex?: number;
        playerSlots?: Array<{ slotIndex: number; type: string; name?: string }>;
        settings?: { mapId?: string };
    };
    /** Short party room code when present. */
    roomCode?: string;
};

export function maxPlayersFromSlotConfig(playerSlots: SlotConfigLobbyGame['playerSlots'], playerCount: number): number {
    if (!playerSlots.length) return playerCount;
    const enabled = playerSlots.filter(s => s.type !== 'Disabled');
    if (enabled.length === 0) return playerCount;
    return Math.max(...enabled.map(s => s.slotIndex)) + 1;
}

export function parseSlotConfigLobbyParticipants(
    players: unknown,
    pendingConfiguration: unknown
): Pick<SlotConfigLobbyGame, 'players' | 'playerSlots' | 'pendingConfiguration' | 'hostSlotIndex'> {
    const pending = pendingConfiguration as SlotConfigLobbyGame['pendingConfiguration'];
    const roster = (players as SlotConfigLobbyGame['players']) ?? [];
    const playerSlots = pending?.playerSlots ?? [];
    // Compact lobby events may omit isAI, but always retain configured seat types.
    const humans = roster.filter(p => !playerSlots.some(s => s.slotIndex === p.slotIndex && s.type === 'AI'));
    return {
        hostSlotIndex: getHostSlotIndex(humans, pending?.hostSlotIndex) ?? undefined,
        players: roster,
        playerSlots,
        pendingConfiguration: pending
    };
}

export function summaryToSlotConfigLobbyGame(summary: LobbyGameSummary): SlotConfigLobbyGame {
    const { players, playerSlots, pendingConfiguration, hostSlotIndex } = parseSlotConfigLobbyParticipants(
        summary.players,
        summary.pendingConfiguration
    );
    return {
        gameId: summary.gameId,
        status: summary.status,
        createdAt: summary.createdAt,
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        hostSlotIndex,
        players,
        playerSlots,
        pendingConfiguration,
        roomCode: summary.roomCode
    };
}

export function apiRowToSlotConfigLobbyGame(row: Record<string, unknown>): SlotConfigLobbyGame {
    const { players, playerSlots, pendingConfiguration, hostSlotIndex } = parseSlotConfigLobbyParticipants(
        row.players,
        row.pendingConfiguration
    );
    return {
        gameId: String(row.gameId),
        status: String(row.status ?? 'PENDING'),
        createdAt: Number(row.createdAt ?? 0),
        playerCount: players.length,
        maxPlayers: maxPlayersFromSlotConfig(playerSlots, players.length),
        hostSlotIndex,
        players,
        playerSlots,
        pendingConfiguration,
        roomCode: typeof row.roomCode === 'string' ? row.roomCode : undefined
    };
}

export function createSlotConfigLobbyMergeOptions<T extends SlotConfigLobbyGame>(options?: {
    summaryToGame?: (summary: LobbyGameSummary) => T;
    /**
     * When the HTTP open-list lags a WebSocket create, callers may keep recent optimistic
     * rows. Default is false: trust the server fetch so vanished PENDING games disappear.
     */
    shouldKeepFetchedExtra?: (game: T) => boolean;
}): LobbyMergeOptions<T> {
    return {
        isStillInLobby: defaultIsPendingLobby,
        sortGames: sortLobbyGamesByCreatedAtDesc,
        summaryToGame: (options?.summaryToGame ?? summaryToSlotConfigLobbyGame) as (summary: LobbyGameSummary) => T,
        shouldKeepFetchedExtra: options?.shouldKeepFetchedExtra ?? (() => false),
        preserveOnUpdate: (prev, updated) =>
            defaultPreserveLobbySummaryFields(prev as T & LobbyGameSummary, updated as T & LobbyGameSummary) as T
    };
}
