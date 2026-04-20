import type { GameRecord } from '$lib/game/types';
import type { GameStorage } from '../../storage/GameStorage';
import { VersionConflictError } from '../../storage/GameStorage';
import { notifyGameUpdateSafe } from '../../websocket/notifyGameUpdateSafe';
import type { GameLoop } from './GameLoop';

const BROADCAST_INTERVAL_MS = 5000;
const SAVE_THROTTLE_MS = 4000;

export async function persistTickState(
    game: GameRecord,
    storage: GameStorage,
    active: { loop: GameLoop; lastBroadcast: number; lastSaveAt: number },
    now: number,
    stateChanged: boolean
): Promise<boolean> {
    const saveThrottled = now - active.lastSaveAt < SAVE_THROTTLE_MS;
    // Always persist when simulation mutated: throttling only idle/no-op ticks avoids stale
    // `lastUpdateAt` on storage while in-memory state advanced (client ordering + reloads).
    if (stateChanged || !saveThrottled) {
        try {
            await storage.saveGame(game, game.lastUpdateAt || 0);
            active.lastSaveAt = now;
        } catch (error) {
            if (error instanceof VersionConflictError) return false;
            throw error;
        }
    }
    const shouldBroadcast = stateChanged || now - active.lastBroadcast >= BROADCAST_INTERVAL_MS;
    if (!shouldBroadcast) return true;
    active.lastBroadcast = now;
    game.gameState = active.loop.getState();
    notifyGameUpdateSafe(game, game.gameId);
    return true;
}
