import type { GameRecord } from './types';
import { GameStatsService } from './GameStatsService';

export async function recordGameStatsAfterSave(
    platform: App.Platform,
    game: GameRecord,
    previousStatus?: string
): Promise<void> {
    const statsService = GameStatsService.create(platform);

    if (game.status === 'ACTIVE' && previousStatus !== 'ACTIVE') {
        await statsService.recordGameStarted();
        return;
    }

    if (game.status === 'COMPLETED' && previousStatus === 'ACTIVE') {
        await statsService.recordGameCompleted(game);
    }
}
