import type { GameRecord } from '#lib/game/types.js';
import { GameStatsService } from './GameStatsService';

export async function recordGameStatsAfterSave(
    platform: App.Platform,
    game: GameRecord,
    previousStatus?: string
): Promise<void> {
    const statsService = GameStatsService.create(platform);

    if (game.status === 'ACTIVE' && previousStatus !== 'ACTIVE') {
        await statsService.recordGameStarted(game);
        return;
    }

    if (game.status === 'COMPLETED' && previousStatus !== 'COMPLETED') {
        await statsService.recordGameCompleted(game);
    }
}
