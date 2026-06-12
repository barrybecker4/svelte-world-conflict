import type { GameRecord } from './types';
import type { GameCacheCoordinator } from './GameCacheCoordinator';
import { logger } from 'multiplayer-framework/shared';

export class GameStatusHandler {
    constructor(_cacheCoordinator: GameCacheCoordinator) {}

    async handleStatusChange(game: GameRecord, previousStatus?: string): Promise<void> {
        const statusChanged = previousStatus !== undefined && previousStatus !== game.status;
        if (game.status === 'COMPLETED' && statusChanged) {
            logger.info(`Game ${game.gameId} completed. Winner: ${game.gameState?.winnerId ?? 'draw'}`);
        }
    }
}
