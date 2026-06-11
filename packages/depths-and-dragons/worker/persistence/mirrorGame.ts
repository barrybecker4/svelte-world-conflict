import { normalizeGameRecord } from '@dnd/game-core/game/normalizeGameRecord';
import type { GameRecord } from '@dnd/game-core/types';
import type { DndWorkerEnv } from '../env';
import { dndLog } from '../dndLog';
import { gameKvKey, sharedStateBase } from './gameKeys';

export async function mirrorGameToKv(env: DndWorkerEnv, game: GameRecord): Promise<void> {
    await env.DND_KV.put(gameKvKey(game.gameId), JSON.stringify(game));
}

export async function loadGameFromKv(env: DndWorkerEnv, gameId: string): Promise<GameRecord | null> {
    const raw = await env.DND_KV.get(gameKvKey(gameId));
    if (!raw) return null;
    try {
        return normalizeGameRecord(JSON.parse(raw) as GameRecord);
    } catch {
        return null;
    }
}

/** Best-effort: copy KV snapshot into shared state so dev:websocket and session stay aligned. */
export async function tryMirrorGameToShared(env: DndWorkerEnv, game: GameRecord): Promise<void> {
    try {
        const res = await fetch(`${sharedStateBase(env)}/state?gameId=${encodeURIComponent(game.gameId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gameRecord: game, expectedLastUpdateAt: game.lastUpdateAt })
        });
        if (res.ok) {
            dndLog(game.gameId, 'shared_state_synced_from_kv', {});
        }
    } catch {
        /* shared worker may be offline */
    }
}
