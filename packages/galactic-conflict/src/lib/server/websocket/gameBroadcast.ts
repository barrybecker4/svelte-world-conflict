import type { GalacticGameStateData } from '$lib/game/entities/gameTypes';
import type { ReduceGalacticConflictResult } from '$lib/game/actions/reduce';
import { toWireAction } from '$lib/game/actions/reduce';
import type { GalacticConflictAction } from '$lib/game/actions/types';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';

/** Broadcast one authoritative action after reduce (includes presentation on simulation steps). */
export async function broadcastGameAction(
    gameId: string,
    state: GalacticGameStateData,
    action: GalacticConflictAction,
    presentation?: ReduceGalacticConflictResult
): Promise<void> {
    const seq = state.actionSeq ?? 0;
    const wireAction = toWireAction(action, presentation);
    await WebSocketNotifications.gameAction(gameId, seq, wireAction);
}

/** Broadcast full state checkpoint at `actionSeq` (join, reconnect, game end). */
export async function broadcastGameSnapshot(gameId: string, state: GalacticGameStateData): Promise<void> {
    await WebSocketNotifications.gameSnapshot(gameId, state, state.actionSeq ?? 0);
}
