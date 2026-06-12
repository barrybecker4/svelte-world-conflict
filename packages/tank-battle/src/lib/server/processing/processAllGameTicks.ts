import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';
import { processGameTick } from './GameTickProcessor';

export async function processAllGameTicks(platform: App.Platform): Promise<{
    processed: number;
    updated: number;
}> {
    const gameStorage = GameStorage.create(platform);
    const activeGames = await gameStorage.getActiveGames();
    const now = Date.now();
    let processed = 0;
    let updated = 0;

    for (const gameRecord of activeGames) {
        processed++;
        const changed = processGameTick(gameRecord, now);
        if (!changed) continue;

        try {
            await gameStorage.saveGame(gameRecord, gameRecord.lastUpdateAt);
            if (gameRecord.gameState) {
                await WebSocketNotifications.gameUpdate(gameRecord.gameId, gameRecord.gameState);
            }
            updated++;
        } catch (error) {
            logger.warn(`Failed to save tick for game ${gameRecord.gameId}:`, error);
        }
    }

    return { processed, updated };
}
