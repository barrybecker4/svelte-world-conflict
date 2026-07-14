import { logger } from '../platform/logger';
import type { CacheStorage } from './cacheStorage';

export type OpenGamesListLike<TInfo> = {
    games: TInfo[];
    lastUpdated: number;
};

export type OpenGamesCacheOptions<TGame extends { gameId: string }, TInfo extends { gameId: string }> = {
    cacheKey: string;
    createGameInfo: (game: TGame) => TInfo;
    /** Return true if the game should remain listed as open; false to remove. */
    shouldKeepInOpenCache: (game: TGame) => boolean;
};

export type OpenGamesCacheHelpers<TGame extends { gameId: string }, TInfo extends { gameId: string }> = {
    OPEN_GAMES_KEY: string;
    updateOpenGamesCache: (game: TGame, storage: CacheStorage) => Promise<void>;
    removeFromOpenGamesCache: (gameId: string, storage: CacheStorage) => Promise<void>;
    getOpenGamesCache: (storage: CacheStorage) => Promise<OpenGamesListLike<TInfo> | null>;
    saveOpenGamesCache: (games: TGame[], storage: CacheStorage) => Promise<void>;
};

/**
 * Helpers for a KV-backed open-games list. Games supply createGameInfo / shouldKeepInOpenCache.
 */
export function createOpenGamesCacheHelpers<TGame extends { gameId: string }, TInfo extends { gameId: string }>(
    options: OpenGamesCacheOptions<TGame, TInfo>
): OpenGamesCacheHelpers<TGame, TInfo> {
    const { cacheKey, createGameInfo, shouldKeepInOpenCache } = options;

    async function removeFromOpenGamesCache(gameId: string, storage: CacheStorage): Promise<void> {
        try {
            const currentList = await storage.get<OpenGamesListLike<TInfo>>(cacheKey);
            if (!currentList) return;

            currentList.games = currentList.games.filter(g => g.gameId !== gameId);
            currentList.lastUpdated = Date.now();

            await storage.put(cacheKey, currentList);
        } catch (error) {
            logger.warn(`Error removing game ${gameId} from open games cache:`, error);
        }
    }

    return {
        OPEN_GAMES_KEY: cacheKey,

        async updateOpenGamesCache(game, storage) {
            if (!shouldKeepInOpenCache(game)) {
                await removeFromOpenGamesCache(game.gameId, storage);
                return;
            }

            try {
                const currentList = (await storage.get<OpenGamesListLike<TInfo>>(cacheKey)) || {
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
                await storage.put(cacheKey, currentList);
            } catch (error) {
                logger.warn(`Error updating open games cache for game ${game.gameId}:`, error);
            }
        },

        removeFromOpenGamesCache,

        async getOpenGamesCache(storage) {
            return storage.get<OpenGamesListLike<TInfo>>(cacheKey);
        },

        async saveOpenGamesCache(games, storage) {
            if (games.length === 0) {
                return;
            }

            await storage.put(cacheKey, {
                games: games.map(createGameInfo),
                lastUpdated: Date.now()
            });
        }
    };
}
