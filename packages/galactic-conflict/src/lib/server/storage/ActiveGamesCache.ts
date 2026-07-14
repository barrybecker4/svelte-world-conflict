import {
    createActiveGamesCacheHelpers,
    logger,
    type ActiveGamesList
} from 'multiplayer-framework/shared';
import type { KVStorage } from './KVStorage';

const helpers = createActiveGamesCacheHelpers('gc_active_games');

export const ACTIVE_GAMES_KEY = helpers.ACTIVE_GAMES_KEY;
export const updateActiveGamesCache = helpers.updateActiveGamesCache;
export const removeFromActiveGamesCache = helpers.removeFromActiveGamesCache;
export const getActiveGamesCache = helpers.getActiveGamesCache;
export const saveActiveGamesCache = helpers.saveActiveGamesCache;
export type { ActiveGamesList };

/**
 * Rebuild the active games cache by performing a full KV scan
 * This should only be called when the cache is missing or suspected to be out of sync
 */
export async function rebuildActiveGamesCache(storage: KVStorage, gameKeyPrefix: string): Promise<ActiveGamesList> {
    logger.info('Rebuilding active games cache from full KV scan');

    const result = await storage.list(gameKeyPrefix);
    const activeGameIds: string[] = [];

    for (const key of result.keys) {
        const game = await storage.get<{ gameId: string; status: string }>(key.name);
        if (game && game.status === 'ACTIVE') {
            activeGameIds.push(game.gameId);
        }
    }

    await saveActiveGamesCache(activeGameIds, storage);

    return {
        gameIds: activeGameIds,
        lastUpdated: Date.now()
    };
}
