import { logger } from '../platform/logger';
import type { CacheStorage } from './cacheStorage';

export type ActiveGamesList = {
    gameIds: string[];
    lastUpdated: number;
};

export type ActiveGamesCacheHelpers = {
    ACTIVE_GAMES_KEY: string;
    updateActiveGamesCache: (gameId: string, storage: CacheStorage) => Promise<void>;
    removeFromActiveGamesCache: (gameId: string, storage: CacheStorage) => Promise<void>;
    getActiveGamesCache: (storage: CacheStorage) => Promise<ActiveGamesList | null>;
    saveActiveGamesCache: (gameIds: string[], storage: CacheStorage) => Promise<void>;
};

/**
 * Helpers for a KV-backed list of ACTIVE game IDs.
 */
export function createActiveGamesCacheHelpers(cacheKey: string): ActiveGamesCacheHelpers {
    return {
        ACTIVE_GAMES_KEY: cacheKey,

        async updateActiveGamesCache(gameId, storage) {
            try {
                const currentList = (await storage.get<ActiveGamesList>(cacheKey)) || {
                    gameIds: [],
                    lastUpdated: Date.now()
                };

                if (!currentList.gameIds.includes(gameId)) {
                    currentList.gameIds.push(gameId);
                    currentList.lastUpdated = Date.now();
                    await storage.put(cacheKey, currentList);
                    logger.debug(
                        `Added game ${gameId} to active games cache (total: ${currentList.gameIds.length})`
                    );
                }
            } catch (error) {
                logger.warn(`Error updating active games cache for game ${gameId}:`, error);
            }
        },

        async removeFromActiveGamesCache(gameId, storage) {
            try {
                const currentList = await storage.get<ActiveGamesList>(cacheKey);
                if (!currentList) return;

                const originalLength = currentList.gameIds.length;
                currentList.gameIds = currentList.gameIds.filter(id => id !== gameId);

                if (currentList.gameIds.length !== originalLength) {
                    currentList.lastUpdated = Date.now();
                    await storage.put(cacheKey, currentList);
                    logger.debug(
                        `Removed game ${gameId} from active games cache (remaining: ${currentList.gameIds.length})`
                    );
                }
            } catch (error) {
                logger.warn(`Error removing game ${gameId} from active games cache:`, error);
            }
        },

        async getActiveGamesCache(storage) {
            return storage.get<ActiveGamesList>(cacheKey);
        },

        async saveActiveGamesCache(gameIds, storage) {
            await storage.put(cacheKey, {
                gameIds,
                lastUpdated: Date.now()
            });
            logger.info(`Rebuilt active games cache with ${gameIds.length} active games`);
        }
    };
}
