/**
 * WebSocket notify from the game-room worker (no Node/Vite env).
 * Uses SHARED_STATE_WORKER_URL from wrangler vars — same pattern as tank-battle.
 */

import { createGameNotifier, logger } from 'multiplayer-framework/shared';
import type { GameStateData, GameState, PlayerRecord } from '#lib/game/types.js';
import type { SingularityWireAction } from '#lib/game/actions/types.js';
import type { ReduceSingularityResult } from '#lib/game/actions/reduce.js';
import { toWireAction } from '#lib/game/actions/reduce.js';
import { serializeGameState } from '#lib/game/state/gameStateSerializer.js';

const ROOM_NOTIFY_STUB_CONFIG = { workerUrl: '', localHost: 'localhost:8787' };

function roomNotifier(workerUrl: string) {
    return createGameNotifier<GameStateData, SingularityWireAction>({
        config: ROOM_NOTIFY_STUB_CONFIG,
        workerUrl
    });
}

export async function notifyGameActionFromRoom(
    workerUrl: string,
    gameId: string,
    state: GameState,
    action: SingularityWireAction,
    result: ReduceSingularityResult
): Promise<void> {
    const seq = state.actionSeq ?? 0;
    const wireAction = toWireAction(action, result);
    try {
        await roomNotifier(workerUrl).gameAction(gameId, seq, wireAction);
    } catch (err) {
        logger.warn(`[roomNotifier] gameAction failed for ${gameId}:`, err);
    }
}

export async function notifyGameSnapshotFromRoom(
    workerUrl: string,
    gameId: string,
    state: GameState,
    players: PlayerRecord[]
): Promise<void> {
    const seq = state.actionSeq ?? 0;
    const humanIds = new Set(players.filter(p => !p.isAI).map(p => p.playerId));
    const stateData = serializeGameState(state, humanIds.size > 0 ? humanIds : undefined);
    try {
        await roomNotifier(workerUrl).gameSnapshot(gameId, stateData, seq);
    } catch (err) {
        logger.warn(`[roomNotifier] gameSnapshot failed for ${gameId}:`, err);
    }
}

export async function notifyGameEndedFromRoom(
    workerUrl: string,
    gameId: string,
    payload: Record<string, unknown>
): Promise<void> {
    try {
        await roomNotifier(workerUrl).gameEnded(gameId, payload as unknown as GameStateData);
    } catch (err) {
        logger.warn(`[roomNotifier] gameEnded failed for ${gameId}:`, err);
    }
}
