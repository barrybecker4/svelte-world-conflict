import { normalizeGameRecord } from '@dnd/game-core/game/normalizeGameRecord';
import type { GameRecord } from '@dnd/game-core/types';
import type { DndWorkerEnv } from '../env';
import { dndLog, dndWarn } from '../dndLog';
import { isLocalWorkerDev, sharedStateBase } from './gameKeys';
import { loadGame } from './loadGame';
import { mergeWorkerStateIntoGame } from './mergeWorkerState';
import { mirrorGameToKv, tryMirrorGameToShared } from './mirrorGame';

/** Write the authoritative snapshot to session KV (and best-effort shared state). */
export async function persistGameRecord(env: DndWorkerEnv, game: GameRecord): Promise<void> {
    const normalized = normalizeGameRecord(game);
    await mirrorGameToKv(env, normalized);
    void tryMirrorGameToShared(env, normalized);
}

export async function saveGame(
    env: DndWorkerEnv,
    game: GameRecord,
    expectedLastUpdateAt?: number
): Promise<number> {
    const started = Date.now();
    let res: Response | undefined;
    try {
        res = await fetch(`${sharedStateBase(env)}/state?gameId=${encodeURIComponent(game.gameId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gameRecord: game, expectedLastUpdateAt })
        });
    } catch {
        dndWarn(game.gameId, 'saveGame_shared_unreachable', { ms: Date.now() - started });
    }

    if (res?.status === 409) {
        dndWarn(game.gameId, 'saveGame_conflict', { ms: Date.now() - started });
        throw new Error('VERSION_CONFLICT');
    }
    if (res?.ok) {
        const data = (await res.json()) as { lastUpdateAt?: number };
        const ts = data.lastUpdateAt ?? Date.now();
        game.lastUpdateAt = ts;
        await mirrorGameToKv(env, game);
        dndLog(game.gameId, 'saveGame_ok', { ms: Date.now() - started });
        return ts;
    }
    if (res) {
        dndWarn(game.gameId, 'saveGame_shared_failed', { status: res.status, ms: Date.now() - started });
    }

    if (!isLocalWorkerDev(env)) {
        throw new Error(
            `Shared state worker save failed (status=${res?.status ?? 'unreachable'})`
        );
    }

    game.lastUpdateAt = Date.now();
    await mirrorGameToKv(env, game);
    dndLog(game.gameId, 'saveGame_kv_ok', { ms: Date.now() - started });
    return game.lastUpdateAt;
}

/** Optimistic save with merge-on-conflict. Mutates `local` in place with merged server state. */
export async function saveGameWithRetry(
    env: DndWorkerEnv,
    local: GameRecord,
    maxAttempts = 5
): Promise<number> {
    let lastError: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
            return await saveGame(env, local, local.lastUpdateAt);
        } catch (e) {
            lastError = e;
            if (!String(e).includes('VERSION_CONFLICT') || attempt === maxAttempts - 1) {
                throw e;
            }
            const fresh = await loadGame(env, local.gameId);
            if (!fresh) throw e;
            const merged = mergeWorkerStateIntoGame(fresh, local);
            Object.assign(local, merged);
            dndWarn(local.gameId, 'saveGame_conflict_retry', { attempt: attempt + 1 });
        }
    }
    throw lastError;
}
