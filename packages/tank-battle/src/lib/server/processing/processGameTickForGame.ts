import type { TankBattleState } from '$lib/game/entities/gameTypes';
import { GameStorage, VersionConflictError } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';
import { processGameTick } from './GameTickProcessor';

const MAX_RETRIES = 3;

export async function processGameTickForGame(
    gameId: string,
    gameStorage: GameStorage,
    now: number
): Promise<{ updated: boolean; gameState: TankBattleState | null }> {
    if (await gameStorage.isRoomSimulating(gameId)) {
        const gameRecord = await gameStorage.loadGame(gameId);
        return { updated: false, gameState: gameRecord?.gameState ?? null };
    }

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        const gameRecord = await gameStorage.loadGameFromKvForTicks(gameId);
        if (!gameRecord?.gameState || gameRecord.status !== 'ACTIVE') {
            return { updated: false, gameState: null };
        }

        const expectedLastUpdateAt = gameRecord.lastUpdateAt;
        const changed = processGameTick(gameRecord, now);
        if (!changed) {
            return { updated: false, gameState: gameRecord.gameState };
        }

        try {
            await gameStorage.saveActiveGameToKv(gameRecord, expectedLastUpdateAt);
            if (gameRecord.gameState) {
                try {
                    await WebSocketNotifications.gameUpdate(gameId, gameRecord.gameState);
                } catch (error) {
                    logger.warn(`Failed to notify game update for ${gameId}:`, error);
                }
            }
            return { updated: true, gameState: gameRecord.gameState };
        } catch (error) {
            if (error instanceof VersionConflictError && attempt < MAX_RETRIES) {
                logger.debug(
                    `Version conflict processing tick for ${gameId} (attempt ${attempt + 1}/${MAX_RETRIES}), retrying`
                );
                continue;
            }
            logger.warn(`Failed to save tick for game ${gameId}:`, error);
            return { updated: false, gameState: gameRecord.gameState };
        }
    }

    return { updated: false, gameState: null };
}
