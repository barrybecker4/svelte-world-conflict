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
    /** Max compare-and-swap style merge retries on concurrent writers. */
    maxCasAttempts?: number;
};

export type OpenGamesCacheHelpers<TGame extends { gameId: string }, TInfo extends { gameId: string }> = {
    OPEN_GAMES_KEY: string;
    updateOpenGamesCache: (game: TGame, storage: CacheStorage) => Promise<void>;
    removeFromOpenGamesCache: (gameId: string, storage: CacheStorage) => Promise<void>;
    getOpenGamesCache: (storage: CacheStorage) => Promise<OpenGamesListLike<TInfo> | null>;
    saveOpenGamesCache: (games: TGame[], storage: CacheStorage) => Promise<void>;
};

const DEFAULT_CAS_ATTEMPTS = 8;

function emptyList<TInfo>(): OpenGamesListLike<TInfo> {
    return { games: [], lastUpdated: Date.now() };
}

function cloneList<TInfo extends { gameId: string }>(list: OpenGamesListLike<TInfo>): OpenGamesListLike<TInfo> {
    return {
        games: list.games.map(game => ({ ...game })),
        lastUpdated: list.lastUpdated
    };
}

/**
 * Merge-retry open-list mutation. Cloudflare KV has no true CAS; we re-read after
 * put and retry if our intended gameId presence/absence was lost to a concurrent write.
 */
export async function mutateOpenGamesListWithCas<TInfo extends { gameId: string }>(options: {
    storage: CacheStorage;
    cacheKey: string;
    mutate: (list: OpenGamesListLike<TInfo>) => void;
    isSatisfied: (list: OpenGamesListLike<TInfo>) => boolean;
    maxAttempts?: number;
}): Promise<void> {
    const maxAttempts = options.maxAttempts ?? DEFAULT_CAS_ATTEMPTS;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const current = (await options.storage.get<OpenGamesListLike<TInfo>>(options.cacheKey)) || emptyList<TInfo>();
        const next = cloneList(current);
        options.mutate(next);
        next.lastUpdated = Date.now();
        await options.storage.put(options.cacheKey, next);

        const after = (await options.storage.get<OpenGamesListLike<TInfo>>(options.cacheKey)) || emptyList<TInfo>();
        if (options.isSatisfied(after)) {
            return;
        }
    }

    logger.warn(`Open games cache CAS exhausted after ${maxAttempts} attempts for key ${options.cacheKey}`);
}

/**
 * Helpers for a KV-backed open-games list. Games supply createGameInfo / shouldKeepInOpenCache.
 */
export function createOpenGamesCacheHelpers<TGame extends { gameId: string }, TInfo extends { gameId: string }>(
    options: OpenGamesCacheOptions<TGame, TInfo>
): OpenGamesCacheHelpers<TGame, TInfo> {
    const { cacheKey, createGameInfo, shouldKeepInOpenCache } = options;
    const maxCasAttempts = options.maxCasAttempts ?? DEFAULT_CAS_ATTEMPTS;

    async function removeFromOpenGamesCache(gameId: string, storage: CacheStorage): Promise<void> {
        try {
            await mutateOpenGamesListWithCas<TInfo>({
                storage,
                cacheKey,
                maxAttempts: maxCasAttempts,
                mutate(list) {
                    list.games = list.games.filter(g => g.gameId !== gameId);
                },
                isSatisfied(list) {
                    return !list.games.some(g => g.gameId === gameId);
                }
            });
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
                const gameInfo = createGameInfo(game);
                await mutateOpenGamesListWithCas<TInfo>({
                    storage,
                    cacheKey,
                    maxAttempts: maxCasAttempts,
                    mutate(list) {
                        const existingIndex = list.games.findIndex(g => g.gameId === game.gameId);
                        if (existingIndex >= 0) {
                            list.games[existingIndex] = gameInfo;
                        } else {
                            list.games.push(gameInfo);
                        }
                    },
                    isSatisfied(list) {
                        return list.games.some(g => g.gameId === game.gameId);
                    }
                });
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
