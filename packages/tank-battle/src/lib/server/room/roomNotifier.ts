import type { TankBattleState } from '$lib/game/entities/gameTypes';
import type { TankBattleAction } from '$lib/game/actions/types';
import { createGameNotifier } from 'multiplayer-framework/shared';

/** Config unused when `workerUrl` is set; avoid importing websocket-config (Vite env) in the room worker. */
const ROOM_NOTIFY_STUB_CONFIG = { workerUrl: '', localHost: 'localhost:8787' };

function roomNotifier(workerUrl: string) {
    return createGameNotifier<TankBattleState, TankBattleAction>({
        config: ROOM_NOTIFY_STUB_CONFIG,
        workerUrl
    });
}

export async function notifyGameSnapshot(
    workerUrl: string,
    gameId: string,
    gameState: TankBattleState,
    seq: number,
    lastUpdateAt?: number
): Promise<void> {
    await roomNotifier(workerUrl).gameSnapshot(gameId, gameState, seq, { lastUpdateAt });
}

export async function notifyGameAction(
    workerUrl: string,
    gameId: string,
    seq: number,
    action: TankBattleAction,
    lastUpdateAt?: number
): Promise<void> {
    await roomNotifier(workerUrl).gameAction(gameId, seq, action, { lastUpdateAt });
}

export async function notifyGameEnded(
    workerUrl: string,
    gameId: string,
    gameState: TankBattleState
): Promise<void> {
    await roomNotifier(workerUrl).gameEnded(gameId, gameState);
}

/** @deprecated Use gameSnapshot / gameAction for live play */
export async function notifyGameUpdate(
    workerUrl: string,
    gameId: string,
    gameState: TankBattleState,
    lastUpdateAt: number
): Promise<void> {
    await roomNotifier(workerUrl).gameUpdate(gameId, gameState, { lastUpdateAt });
}
