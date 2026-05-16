import type { GameRecord } from '../src/lib/game/types';
import type { DndWorkerEnv } from './env';

export async function notifyMultiplayerGameUpdate(env: DndWorkerEnv, game: GameRecord): Promise<void> {
    const base = env.SHARED_STATE_WORKER_URL ?? 'http://localhost:8787';
    const message = { type: 'gameUpdate', gameState: game, timestamp: Date.now() };
    try {
        await fetch(`${base}/notify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gameId: game.gameId, message }),
            signal: AbortSignal.timeout(3000)
        });
    } catch {
        /* multiplayer notify is best-effort */
    }
}
