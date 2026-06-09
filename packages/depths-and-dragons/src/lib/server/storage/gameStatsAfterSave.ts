import { logger } from 'multiplayer-framework/shared';
import type { GameRecord, GameStatus } from '@dnd/game-core/types';
import { GameStatsService } from './GameStatsService';

export async function recordStatsAfterSave(
    platform: App.Platform,
    game: GameRecord,
    statusBefore?: GameStatus
): Promise<void> {
    try {
        const stats = GameStatsService.create(platform);
        if (statusBefore !== 'ACTIVE' && game.status === 'ACTIVE') {
            await stats.recordGameSession(game);
        }
        if (statusBefore !== 'COMPLETED' && game.status === 'COMPLETED') {
            await stats.recordGameCompleted(game);
        }
        if (statusBefore === 'ACTIVE' && game.status === 'PAUSED') {
            await stats.recordGameAbandoned(game);
        }
    } catch (error) {
        logger.warn(`[GameStorage] Failed to record stats for ${game.gameId}:`, error);
    }
}
