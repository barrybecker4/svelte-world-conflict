import { processGameTick } from '$lib/server/game/loop/GameLoopService';
import type { GameRecord } from '$lib/game/types';
import type { GameStorage } from '$lib/server/storage/GameStorage';

/**
 * Runs one tick; if the loop returns null (no in-memory work), reloads from storage
 * so callers still see a COMPLETED game record after the final tick.
 */
export async function getUpdatedGameAfterTick(gameId: string, storage: GameStorage): Promise<GameRecord | null> {
    const result = await processGameTick(gameId, storage);
    if (result !== null) {
        return result;
    }
    const completedGame = await storage.getGame(gameId);
    if (completedGame?.status === 'COMPLETED') {
        return completedGame;
    }
    return null;
}
