import type { Player, PendingGameConfiguration } from '#lib/game/entities/gameTypes.js';
import { createOpenGamesCacheHelpers } from 'multiplayer-framework/shared';
import type { GameRecord } from './types';
import { hasOpenSlots } from './gameSlots';
import { maxPlayersForGame } from './maxPlayers';

export const OPEN_GAMES_KEY = 'splash_open_games';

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

export function createGameInfo(game: GameRecord): OpenGamesList['games'][0] {
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: 'PENDING' as const,
        createdAt: game.createdAt,
        playerCount: game.players.length,
        maxPlayers: maxPlayersForGame(game),
        gameType: game.gameType,
        players: game.players,
        pendingConfiguration: game.pendingConfiguration
    };
}

function shouldKeepInOpenCache(game: GameRecord): boolean {
    return game.status === 'PENDING' && hasOpenSlots(game);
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
