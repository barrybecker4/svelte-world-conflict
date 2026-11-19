import type { GameRecord } from '#lib/game/types.js';
import type { GameStorage } from '../../storage/GameStorage';
import { VersionConflictError } from '../../storage/GameStorage';
import { broadcastGameAction } from '../../websocket/gameBroadcast';
import { notifyGameActionFromRoom } from '../room/roomNotifier';
import type { ActiveLoopEntry } from './gameLoopMerge';
import type { SingularityWireAction } from '#lib/game/actions/types.js';
import type { ReduceSingularityResult } from '#lib/game/actions/reduce.js';

const BROADCAST_INTERVAL_MS = 5000;
const SAVE_THROTTLE_MS = 4000;

export interface TickBroadcastContext {
    action: SingularityWireAction;
    result: ReduceSingularityResult;
}

export async function persistTickState(
    game: GameRecord,
    storage: GameStorage,
    active: Pick<ActiveLoopEntry, 'state' | 'lastBroadcast' | 'lastSaveAt'>,
    now: number,
    stateChanged: boolean,
    broadcastContext?: TickBroadcastContext,
    websocketWorkerUrl?: string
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
    game.gameState = active.state;

    // New: broadcast gameAction for action-sync clients (ADR 0009)
    if (broadcastContext && game.gameState) {
        if (websocketWorkerUrl) {
            notifyGameActionFromRoom(
                websocketWorkerUrl,
                game.gameId,
                game.gameState,
                broadcastContext.action,
                broadcastContext.result
            ).catch(() => {});
        } else {
            broadcastGameAction(game.gameId, game.gameState, broadcastContext.action, broadcastContext.result).catch(
                () => {}
            );
        }
    }
    return true;
}
