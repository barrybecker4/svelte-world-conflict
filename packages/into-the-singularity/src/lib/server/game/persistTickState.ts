import type { GameRecord } from '$lib/game/types';
import type { GameStorage } from '../storage/GameStorage';
import { VersionConflictError } from '../storage/GameStorage';
import { WebSocketNotifications } from '../websocket/WebSocketNotifications';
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
    if (!saveThrottled) {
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
    WebSocketNotifications.gameUpdate(game).catch(() => {});
    return true;
}
