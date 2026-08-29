import type { GameRecord } from './types';
import { GameStatsService } from './GameStatsService';
import { recordPlatformPlayForUsers } from 'multiplayer-framework/server';

/** Local COMPLETED path; room games record completion via SnakeRoom.onGameCompleted. */
export async function recordGameStatsAfterSave(
    platform: App.Platform,
    game: GameRecord,
    previousStatus?: string
): Promise<void> {
    const statsService = GameStatsService.create(platform);

    if (game.status === 'ACTIVE' && previousStatus !== 'ACTIVE') {
        await statsService.recordGameStarted(game);
        void recordPlatformPlayForUsers(
            platform.env?.AUTH_KV,
            game.players.filter(p => !p.isAI).map(p => p.userId),
            'snake',
            'started'
        );
        return;
    }

    if (game.status === 'COMPLETED' && previousStatus === 'ACTIVE') {
        await statsService.recordGameCompleted(game);
        void recordPlatformPlayForUsers(
            platform.env?.AUTH_KV,
            game.players.filter(p => !p.isAI).map(p => p.userId),
            'snake',
            'completed'
        );
    }
}
