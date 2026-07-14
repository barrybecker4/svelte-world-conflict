import type { CacheStorage } from './cacheStorage';

export type GameCacheCoordinatorOptions<TGame extends { gameId: string; status: string }> = {
    updateOpenGamesCache: (game: TGame, storage: CacheStorage) => Promise<void>;
    removeFromOpenGamesCache: (gameId: string, storage: CacheStorage) => Promise<void>;
    updateActiveGamesCache: (gameId: string, storage: CacheStorage) => Promise<void>;
    removeFromActiveGamesCache: (gameId: string, storage: CacheStorage) => Promise<void>;
    pendingStatus?: string;
    activeStatus?: string;
};

/**
 * Coordinates open-games and active-games cache updates on save/delete.
 */
export class GameCacheCoordinator<TGame extends { gameId: string; status: string }> {
    private readonly storage: CacheStorage;
    private readonly options: Required<
        Pick<GameCacheCoordinatorOptions<TGame>, 'pendingStatus' | 'activeStatus'>
    > &
        Omit<GameCacheCoordinatorOptions<TGame>, 'pendingStatus' | 'activeStatus'>;

    constructor(storage: CacheStorage, options: GameCacheCoordinatorOptions<TGame>) {
        this.storage = storage;
        this.options = {
            pendingStatus: 'PENDING',
            activeStatus: 'ACTIVE',
            ...options
        };
    }

    async onGameSaved(game: TGame, previousStatus?: string): Promise<void> {
        const statusChanged = previousStatus !== undefined && previousStatus !== game.status;
        const { pendingStatus, activeStatus } = this.options;

        if (game.status === pendingStatus) {
            await this.options.updateOpenGamesCache(game, this.storage);
        } else {
            await this.options.removeFromOpenGamesCache(game.gameId, this.storage);
        }

        if (game.status === activeStatus) {
            await this.options.updateActiveGamesCache(game.gameId, this.storage);
        } else if (statusChanged && previousStatus === activeStatus) {
            await this.options.removeFromActiveGamesCache(game.gameId, this.storage);
        }
    }

    async onGameDeleted(gameId: string): Promise<void> {
        await this.options.removeFromOpenGamesCache(gameId, this.storage);
        await this.options.removeFromActiveGamesCache(gameId, this.storage);
    }
}
