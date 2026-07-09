import { logger } from '../../shared/platform/logger';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';

export type StaleGameRow = {
    gameId: string;
    createdAt: number;
};

export type OpenGamesStorageLike<TRow> = {
    getOpenGames(): Promise<TRow[]>;
};

export type OpenGamesStorageWithDelete<TRow extends StaleGameRow> = OpenGamesStorageLike<TRow> & {
    deleteGame(gameId: string): Promise<void>;
};

export type CreateSimpleOpenGamesHandlerOptions<TPlatform, TRow> = {
    createStorage: (platform: TPlatform) => OpenGamesStorageLike<TRow>;
};

export function createSimpleOpenGamesHandler<TPlatform, TRow>(
    options: CreateSimpleOpenGamesHandlerOptions<TPlatform, TRow>
) {
    return async ({ platform }: { platform: unknown }): Promise<Response> => {
        try {
            const validPlatform = requirePlatform(platform as TPlatform | undefined);
            const storage = options.createStorage(validPlatform);
            const games = await storage.getOpenGames();
            return jsonResponse({ games });
        } catch (error) {
            logger.error('Failed to get open games:', error);
            return jsonResponse({ error: 'Failed to load open games' }, 500);
        }
    };
}

export type CreateStaleOpenGamesHandlerOptions<TPlatform, TStorage, TGame extends StaleGameRow, TRow> = {
    createStorage: (platform: TPlatform) => TStorage;
    loadGames: (storage: TStorage) => Promise<TGame[]>;
    deleteExpired: (storage: TStorage, gameId: string) => Promise<void>;
    staleTimeoutMs: number;
    formatGame: (game: TGame, now: number) => TRow;
    assertPlatform?: (platform: TPlatform) => Response | void;
};

export async function listOpenGamesWithStaleCleanup<TGame extends StaleGameRow, TRow>(options: {
    games: TGame[];
    staleTimeoutMs: number;
    deleteExpired: (gameId: string) => Promise<void>;
    formatGame: (game: TGame, now: number) => TRow;
}): Promise<TRow[]> {
    const now = Date.now();
    const validGames = options.games.filter(game => now - game.createdAt < options.staleTimeoutMs);
    const expiredGames = options.games.filter(game => now - game.createdAt >= options.staleTimeoutMs);

    if (expiredGames.length > 0) {
        logger.debug(`Cleaning up ${expiredGames.length} expired games from storage`);
        for (const expiredGame of expiredGames) {
            try {
                await options.deleteExpired(expiredGame.gameId);
            } catch (error) {
                logger.error(`Failed to delete expired game ${expiredGame.gameId}:`, error);
            }
        }
    }

    return validGames.map(game => options.formatGame(game, now));
}

export function createStaleOpenGamesHandler<TPlatform, TStorage, TGame extends StaleGameRow, TRow>(
    options: CreateStaleOpenGamesHandlerOptions<TPlatform, TStorage, TGame, TRow>
) {
    return async ({ platform }: { platform: unknown }): Promise<Response> => {
        try {
            const validPlatform = requirePlatform(platform as TPlatform | undefined);
            if (options.assertPlatform) {
                const denied = options.assertPlatform(validPlatform);
                if (denied) return denied;
            }

            const storage = options.createStorage(validPlatform);
            const games = await options.loadGames(storage);
            const rows = await listOpenGamesWithStaleCleanup({
                games,
                staleTimeoutMs: options.staleTimeoutMs,
                deleteExpired: gameId => options.deleteExpired(storage, gameId),
                formatGame: options.formatGame
            });
            return jsonResponse({ games: rows });
        } catch (error) {
            logger.error('Failed to get open games:', error);
            return jsonResponse({ error: 'Failed to load games' }, 500);
        }
    };
}
