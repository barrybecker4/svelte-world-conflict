import type { GameStateData } from '#lib/game/entities/gameTypes.js';
import type { ReduceWorldConflictResult } from '#lib/game/actions/reduce.js';
import { toWireAction } from '#lib/game/actions/reduce.js';
import type { WorldConflictAction } from '#lib/game/actions/types.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';

/** Broadcast one authoritative action after reduce (includes presentation on army moves). */
export async function broadcastGameAction(
    gameId: string,
    state: GameStateData,
    action: WorldConflictAction,
    presentation?: ReduceWorldConflictResult
): Promise<void> {
    const seq = state.actionSeq ?? 0;
    const wireAction = toWireAction(action, presentation);
    await WebSocketNotifications.gameAction(gameId, seq, wireAction);
}

/** Broadcast full state checkpoint at `actionSeq` (join, reconnect, turn batch end, game end). */
export async function broadcastGameSnapshot(gameId: string, state: GameStateData): Promise<void> {
    await WebSocketNotifications.gameSnapshot(gameId, state, state.actionSeq ?? 0);
}
