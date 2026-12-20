/**
 * Open Games Cache - Manages cached list of open games for lobby (galactic-conflict pattern)
 */

import type { GameRecord, PlayerRecord, PendingGameConfiguration } from '#lib/game/types.js';
import type { KVStorageAdapter } from 'multiplayer-framework/server';
import { logger } from 'multiplayer-framework/shared';

export const OPEN_GAMES_KEY = 'its_open_games';

export interface OpenGamesList {
    games: Array<{
        gameId: string;
        roomCode?: string;
        status: 'PENDING';
        playerCount: number;
        maxPlayers: number;
        createdAt: number;
        players?: PlayerRecord[];
        pendingConfiguration?: PendingGameConfiguration;
    }>;
    lastUpdated: number;
}

function createGameInfo(game: GameRecord): OpenGamesList['games'][0] {
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: 'PENDING',
        playerCount: game.players.length,
        maxPlayers: game.pendingConfiguration?.playerSlots?.length ?? 100,
        createdAt: game.createdAt,
        players: game.players,
        pendingConfiguration: game.pendingConfiguration
    };
}

function hasOpenSlots(game: GameRecord): boolean {
    if (!game.pendingConfiguration?.playerSlots) return false;
    return game.pendingConfiguration.playerSlots.some(slot => {
        if (slot.type !== 'Open') return false;
        return !game.players.some(p => p.slotIndex === slot.slotIndex);
    });
}

export async function updateOpenGamesCache(game: GameRecord, storage: KVStorageAdapter): Promise<void> {
    if (game.status !== 'PENDING') return;
    if (!hasOpenSlots(game)) {
        await removeFromOpenGamesCache(game.gameId, storage);
        return;
    }

    try {
        const currentList = (await storage.get<OpenGamesList>(OPEN_GAMES_KEY)) || {
            games: [],
            lastUpdated: Date.now()
        };
        const gameInfo = createGameInfo(game);
        const existingIndex = currentList.games.findIndex(g => g.gameId === game.gameId);
        if (existingIndex >= 0) {
            currentList.games[existingIndex] = gameInfo;
        } else {
            currentList.games.push(gameInfo);
        }
        currentList.lastUpdated = Date.now();
        await storage.put(OPEN_GAMES_KEY, currentList);
    } catch (error) {
        logger.warn('Error updating open games cache for game', game.gameId, error);
    }
}

export async function removeFromOpenGamesCache(gameId: string, storage: KVStorageAdapter): Promise<void> {
    try {
        const currentList = await storage.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!currentList) return;
        if (!currentList.games.some(g => g.gameId === gameId)) return;
        currentList.games = currentList.games.filter(g => g.gameId !== gameId);
        currentList.lastUpdated = Date.now();
        await storage.put(OPEN_GAMES_KEY, currentList);
    } catch (error) {
        logger.warn('Error removing game from open games cache', gameId, error);
    }
}

export async function getOpenGamesCache(storage: KVStorageAdapter): Promise<OpenGamesList | null> {
    return storage.get<OpenGamesList>(OPEN_GAMES_KEY);
}
