import { logger } from '../platform/logger';

export type GameStorageWithDelete = {
    deleteGame(gameId: string): Promise<void>;
};

/**
 * Delete stale game records; logs and continues on individual failures.
 */
export async function deleteStaleGames(
    staleGameIds: string[],
    gameStorage: GameStorageWithDelete
): Promise<void> {
    if (staleGameIds.length === 0) {
        return;
    }

    logger.info(`Removing ${staleGameIds.length} stale game(s) from storage`);
    for (const gameId of staleGameIds) {
        try {
            await gameStorage.deleteGame(gameId);
        } catch (error) {
            logger.error(`Failed to delete stale game ${gameId}:`, error);
        }
    }
}
