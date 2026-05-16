import type { GameRecord } from '../src/lib/game/types';
import type { DndWorkerEnv } from './env';

export async function loadGame(env: DndWorkerEnv, gameId: string): Promise<GameRecord | null> {
    const base = env.SHARED_STATE_WORKER_URL ?? 'http://localhost:8787';
    const res = await fetch(`${base}/state?gameId=${encodeURIComponent(gameId)}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
    });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    const data = (await res.json()) as { gameRecord?: GameRecord };
    return data.gameRecord ?? null;
}

export async function saveGame(
    env: DndWorkerEnv,
    game: GameRecord,
    expectedLastUpdateAt?: number
): Promise<number> {
    const base = env.SHARED_STATE_WORKER_URL ?? 'http://localhost:8787';
    const res = await fetch(`${base}/state?gameId=${encodeURIComponent(game.gameId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameRecord: game, expectedLastUpdateAt })
    });
    if (res.status === 409) throw new Error('VERSION_CONFLICT');
    if (!res.ok) throw new Error(`saveGame failed: ${res.status}`);
    const data = (await res.json()) as { lastUpdateAt?: number };
    const ts = data.lastUpdateAt ?? Date.now();
    game.lastUpdateAt = ts;
    return ts;
}
