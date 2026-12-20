import type { OpenGameDisplay } from '#lib/OpenGamesManager.js';
import type { OpenGameInfo } from '#lib/game/types.js';
import {
    createDefaultPendingLobbyMergeOptions,
    mergeFetchedNamedSeatOpenGamesWithExisting,
    summaryToNamedSeatLobbyRow,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';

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
        hintsEnabled: g.hintsEnabled,
        turnSeconds: g.turnSeconds,
        players: g.players
    };
}

export function summaryToOpenGameDisplay(summary: Parameters<typeof summaryToNamedSeatLobbyRow>[0]): OpenGameDisplay {
    return { ...summaryToNamedSeatLobbyRow(summary), roomCode: summary.roomCode };
}

export function createBabbleLobbyMergeOptions(): LobbyMergeOptions<OpenGameDisplay> {
    return createDefaultPendingLobbyMergeOptions({ summaryToGame: summaryToOpenGameDisplay });
}

export function mergeFetchedOpenGamesWithExisting(
    current: OpenGameDisplay[],
    fetched: OpenGameDisplay[]
): OpenGameDisplay[] {
    return mergeFetchedNamedSeatOpenGamesWithExisting(current, fetched);
}
