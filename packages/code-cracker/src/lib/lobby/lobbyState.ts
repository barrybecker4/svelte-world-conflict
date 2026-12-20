import type { OpenGameInfo } from '#lib/game/types.js';
import {
    createDefaultPendingLobbyMergeOptions,
    mergeFetchedNamedSeatOpenGamesWithExisting,
    summaryToNamedSeatLobbyRow,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';

export interface OpenGameDisplay {
    gameId: string;
    roomCode?: string;
    status: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: Array<{ slotIndex: number; name: string }>;
}

export function toOpenGameDisplay(g: OpenGameInfo): OpenGameDisplay {
    return {
        gameId: g.gameId,
        roomCode: g.roomCode,
        status: g.status,
        creator: g.players?.[0]?.name ?? '—',
        playerCount: g.playerCount ?? g.players?.filter(p => p.name).length ?? 0,
        maxPlayers: g.maxPlayers,
        createdAt: g.createdAt,
        players: g.players
    };
}

export function summaryToOpenGameDisplay(
    summary: Parameters<typeof summaryToNamedSeatLobbyRow>[0]
): OpenGameDisplay {
    return { ...summaryToNamedSeatLobbyRow(summary), roomCode: summary.roomCode };
}

export function createMbLobbyMergeOptions(): LobbyMergeOptions<OpenGameDisplay> {
    return createDefaultPendingLobbyMergeOptions({ summaryToGame: summaryToOpenGameDisplay });
}

export function mergeFetchedOpenGamesWithExisting(
    current: OpenGameDisplay[],
    fetched: OpenGameDisplay[]
): OpenGameDisplay[] {
    return mergeFetchedNamedSeatOpenGamesWithExisting(current, fetched);
}
