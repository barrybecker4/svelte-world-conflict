import type { GameDifficulty } from '@dnd/game-core/types';
import type { LobbyGameSummary, LobbyUpdateMessage } from 'multiplayer-framework/shared';

export interface OpenGameDisplay {
    gameId: string;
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
    const players = (raw.players as { name?: string; slotIndex?: number }[] | undefined)?.map((p, i) => ({
        slotIndex: p.slotIndex ?? i,
        name: p.name ?? ''
    }));
    return {
        gameId: String(raw.gameId),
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
    return [...games].sort((a, b) => b.createdAt - a.createdAt);
}

export function mergeFetchedOpenGamesWithExisting(
    current: OpenGameDisplay[],
    fetched: OpenGameDisplay[]
): OpenGameDisplay[] {
    if (!current.length) return sortOpenGames(fetched);
    const fetchedIds = new Set(fetched.map((g) => g.gameId));
    const extra = current.filter((g) => !fetchedIds.has(g.gameId) && g.playerCount < g.maxPlayers);
    return sortOpenGames([...fetched, ...extra]);
}

export function getOptimisticGameFromMessage(message?: LobbyUpdateMessage): DndLobbyGameSummary | undefined {
    if (!message || message.event !== 'gameCreated' || !message.game) return undefined;
    return message.game as DndLobbyGameSummary;
}

export function getGameUpdatedFromMessage(message?: LobbyUpdateMessage): DndLobbyGameSummary | undefined {
    if (!message || message.event !== 'gameUpdated' || !message.game) return undefined;
    return message.game as DndLobbyGameSummary;
}

export function getGameRemovedIdFromMessage(message?: LobbyUpdateMessage): string | undefined {
    if (!message || message.event !== 'gameRemoved' || !message.gameId) return undefined;
    return message.gameId;
}

export function mergeOptimisticIntoGames(
    currentGames: OpenGameDisplay[],
    optimisticGame: DndLobbyGameSummary
): OpenGameDisplay[] {
    const display = toOpenGameDisplay(optimisticGame as Record<string, unknown>);
    if (currentGames.some((g) => g.gameId === display.gameId)) return currentGames;
    return sortOpenGames([display, ...currentGames]);
}

export function mergeGameUpdateIntoGames(
    currentGames: OpenGameDisplay[],
    updated: DndLobbyGameSummary
): OpenGameDisplay[] {
    if (updated.status !== 'PENDING' && updated.status !== 'PAUSED') {
        return currentGames.filter((g) => g.gameId !== updated.gameId);
    }
    const display = toOpenGameDisplay(updated as Record<string, unknown>);
    const idx = currentGames.findIndex((g) => g.gameId === display.gameId);
    if (idx === -1) return sortOpenGames([display, ...currentGames]);
    const prev = currentGames[idx]!;
    const next: OpenGameDisplay = {
        ...prev,
        ...display,
        players: display.players ?? prev.players,
        scenarioTitle: display.scenarioTitle ?? prev.scenarioTitle,
        difficulty: display.difficulty ?? prev.difficulty
    };
    const copy = [...currentGames];
    copy[idx] = next;
    return sortOpenGames(copy);
}
