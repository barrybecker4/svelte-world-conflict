import type { GameDifficulty } from '@dnd/game-core/types';
import {
    defaultIsPendingOrPausedLobby,
    mergeFetchedWithExisting,
    sortLobbyGamesByCreatedAtDesc,
    type LobbyGameSummary,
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
    scenarioTitle?: string;
    difficulty?: GameDifficulty;
    players?: Array<{ slotIndex: number; name: string }>;
}

export type DndLobbyGameSummary = LobbyGameSummary & {
    scenarioTitle?: string;
    difficulty?: GameDifficulty;
    creator?: string;
};

export function toOpenGameDisplay(raw: Record<string, unknown>): OpenGameDisplay {
    if (raw.gameId == null || raw.gameId === '') {
        throw new Error('Open game row missing gameId');
    }
    const players = (raw.players as { name?: string; slotIndex?: number }[] | undefined)?.map((p, i) => ({
        slotIndex: p.slotIndex ?? i,
        name: p.name ?? ''
    }));
    return {
        gameId: String(raw.gameId),
        roomCode: typeof raw.roomCode === 'string' ? raw.roomCode : undefined,
        status: String(raw.status ?? 'PENDING'),
        creator: (players?.[0]?.name?.trim() || (raw.creator as string | undefined)) ?? '—',
        playerCount: Number(raw.playerCount ?? 0),
        maxPlayers: Number(raw.maxPlayers ?? 4),
        createdAt: Number(raw.createdAt ?? 0),
        scenarioTitle: raw.scenarioTitle as string | undefined,
        difficulty: raw.difficulty as GameDifficulty | undefined,
        players
    };
}

export function sortOpenGames(games: OpenGameDisplay[]): OpenGameDisplay[] {
    return sortLobbyGamesByCreatedAtDesc(games);
}

function preserveDndDisplay(prev: OpenGameDisplay, updated: OpenGameDisplay): OpenGameDisplay {
    return {
        ...prev,
        ...updated,
        roomCode: updated.status === 'PENDING' ? updated.roomCode ?? prev.roomCode : undefined,
        players: updated.players ?? prev.players,
        scenarioTitle: updated.scenarioTitle ?? prev.scenarioTitle,
        difficulty: updated.difficulty ?? prev.difficulty
    };
}

export function summaryToOpenGameDisplay(summary: LobbyGameSummary): OpenGameDisplay {
    const extra = summary as DndLobbyGameSummary;
    const players = (summary.players as OpenGameDisplay['players']) ?? undefined;
    return {
        gameId: summary.gameId,
        roomCode: summary.roomCode,
        status: summary.status,
        creator: extra.creator ?? players?.[0]?.name?.trim() ?? '—',
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        createdAt: summary.createdAt,
        scenarioTitle: extra.scenarioTitle,
        difficulty: extra.difficulty,
        players
    };
}

export function createDndLobbyMergeOptions(): LobbyMergeOptions<OpenGameDisplay> {
    return {
        isStillInLobby: defaultIsPendingOrPausedLobby,
        sortGames: sortOpenGames,
        summaryToGame: summaryToOpenGameDisplay,
        shouldKeepFetchedExtra: game => game.playerCount < game.maxPlayers,
        preserveOnUpdate: preserveDndDisplay
    };
}

export function mergeFetchedOpenGamesWithExisting(
    current: OpenGameDisplay[],
    fetched: OpenGameDisplay[]
): OpenGameDisplay[] {
    return mergeFetchedWithExisting(current, fetched, {
        sortGames: sortOpenGames,
        shouldKeepFetchedExtra: game => game.playerCount < game.maxPlayers
    });
}
