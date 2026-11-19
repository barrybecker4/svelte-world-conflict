import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import type { ReduceGalactopolyResult } from '#lib/game/actions/reduce.js';
import { toWireAction } from '#lib/game/actions/reduce.js';
import type { GalactopolyAction } from '#lib/game/actions/types.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';

/** Broadcast one authoritative action after reduce (includes presentation on wire only). */
export async function broadcastGameAction(
    gameId: string,
    state: GalactopolyGameStateData,
    action: GalactopolyAction,
    presentation?: ReduceGalactopolyResult
): Promise<void> {
    const seq = state.actionSeq ?? 0;
    const wireAction = toWireAction(action, presentation);
    await WebSocketNotifications.gameAction(gameId, seq, wireAction);
}

/** Broadcast full state checkpoint at `actionSeq` (join, reconnect, AI batch, game end). */
export async function broadcastGameSnapshot(
    gameId: string,
    state: GalactopolyGameStateData,
    presentation?: ReduceGalactopolyResult
): Promise<void> {
    const seq = state.actionSeq ?? 0;
    await WebSocketNotifications.gameSnapshot(gameId, state, seq, presentation);
}
