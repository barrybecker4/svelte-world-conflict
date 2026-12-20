import type { Player, PendingGameConfiguration } from '#lib/game/entities/gameTypes.js';
import { createOpenGamesCacheHelpers } from 'multiplayer-framework/shared';
import type { GameRecord } from './GameStorage';

export const OPEN_GAMES_KEY = 'wf_open_games';

export interface OpenGamesList {
    games: Array<{
        gameId: string;
        roomCode?: string;
        status: 'PENDING';
        createdAt: number;
        playerCount: number;
        maxPlayers: number;
        gameType: 'MULTIPLAYER' | 'AI';
        players?: Player[];
        pendingConfiguration?: PendingGameConfiguration;
    }>;
    lastUpdated: number;
}

/**
 * Create game info object for cache.
 * Always includes pendingConfiguration.playerSlots so rematch Open seats stay joinable in the lobby.
 */
export function createGameInfo(game: GameRecord): OpenGamesList['games'][0] {
    const enabledSlots = game.pendingConfiguration?.playerSlots?.filter(s => s.type !== 'Disabled') ?? [];
    const maxPlayers =
        enabledSlots.length > 0 ? Math.max(...enabledSlots.map(s => s.slotIndex)) + 1 : game.players.length;

    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: 'PENDING' as const,
        createdAt: game.createdAt,
        playerCount: game.players.length,
        maxPlayers,
        gameType: game.gameType,
        players: game.players,
        pendingConfiguration: game.pendingConfiguration
    };
}

/** True when PENDING rematch (or lobby) still has an unfilled Open seat. */
export function shouldKeepInOpenCache(game: GameRecord): boolean {
    if (game.status !== 'PENDING' || !game.pendingConfiguration?.playerSlots) return false;
    return game.pendingConfiguration.playerSlots.some(slot => {
        if (slot.type !== 'Open') return false;
        return !game.players.some(p => p.slotIndex === slot.slotIndex);
    });
}

const helpers = createOpenGamesCacheHelpers<GameRecord, OpenGamesList['games'][0]>({
    cacheKey: OPEN_GAMES_KEY,
    createGameInfo,
    shouldKeepInOpenCache
});

export const updateOpenGamesCache = helpers.updateOpenGamesCache;
export const removeFromOpenGamesCache = helpers.removeFromOpenGamesCache;
export const getOpenGamesCache = helpers.getOpenGamesCache;
export const saveOpenGamesCache = helpers.saveOpenGamesCache;
