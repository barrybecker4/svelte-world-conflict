import { GameStorage, VersionConflictError } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';
import { processGameTick } from './GameTickProcessor';

const MAX_RETRIES = 3;

export async function processGameTickForGame(
    gameId: string,
    gameStorage: GameStorage,
    now: number
): Promise<boolean> {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        const gameRecord = await gameStorage.loadGame(gameId);
        if (!gameRecord?.gameState || gameRecord.status !== 'ACTIVE') {
            return false;
        }

        const expectedLastUpdateAt = gameRecord.lastUpdateAt;
        const changed = processGameTick(gameRecord, now);
        if (!changed) {
            return false;
        }

        try {
            await gameStorage.saveGame(gameRecord, expectedLastUpdateAt);
            if (gameRecord.gameState) {
                await WebSocketNotifications.gameUpdate(gameId, gameRecord.gameState);
            }
            return true;
        } catch (error) {
            if (error instanceof VersionConflictError && attempt < MAX_RETRIES) {
                logger.debug(
                    `Version conflict processing tick for ${gameId} (attempt ${attempt + 1}/${MAX_RETRIES}), retrying`
                );
                continue;
            }
            logger.warn(`Failed to save tick for game ${gameId}:`, error);
            return false;
        }
    }

    return false;
}
