/**
 * Action-sync broadcast utilities for Into the Singularity.
 * Uses `createGameNotifier` from multiplayer-framework (ADR 0005 pattern).
 */

import { createGameNotifier, logger } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import type { GameState, GameStateData, PlayerRecord } from '#lib/game/types.js';
import type { SingularityWireAction } from '#lib/game/actions/types.js';
import type { ReduceSingularityResult } from '#lib/game/actions/reduce.js';
import { toWireAction } from '#lib/game/actions/reduce.js';
import { serializeGameState } from '#lib/game/state/gameStateSerializer.js';

const gameNotifier = createGameNotifier<GameStateData, SingularityWireAction>({
    config: WEBSOCKET_CONFIG
});

/**
 * Broadcast one authoritative action after reduce (with optional presentation).
 */
export async function broadcastGameAction(
    gameId: string,
    state: GameState,
    action: SingularityWireAction,
    result: ReduceSingularityResult
): Promise<void> {
    const seq = state.actionSeq ?? 0;
    const wireAction = toWireAction(action, result);
    try {
        await gameNotifier.gameAction(gameId, seq, wireAction);
    } catch (err) {
        logger.warn(`[gameBroadcast] gameAction broadcast failed for game ${gameId}:`, err);
    }
}

/**
 * Broadcast a full-state checkpoint (join, reconnect, game end, after gap).
 */
export async function broadcastGameSnapshot(gameId: string, state: GameState, players: PlayerRecord[]): Promise<void> {
    const seq = state.actionSeq ?? 0;
    const humanIds = new Set(players.filter(p => !p.isAI).map(p => p.playerId));
    const stateData = serializeGameState(state, humanIds.size > 0 ? humanIds : undefined);
    try {
        await gameNotifier.gameSnapshot(gameId, stateData, seq);
    } catch (err) {
        logger.warn(`[gameBroadcast] gameSnapshot broadcast failed for game ${gameId}:`, err);
    }
}
