import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import type { MqWorkerEnv } from '../env';
import { mqLog, mqWarn } from '../mqLog';
import { gameKvKey, isLocalWorkerDev, sharedStateBase } from './gameKeys';
import { preferRicherMq } from './mqMerge';

/** Avoid blocking the DO forever when the shared worker accepts TCP but never responds. */
const SHARED_FETCH_TIMEOUT_MS = 3_000;

async function fetchShared(url: string, init?: RequestInit): Promise<Response | undefined> {
    try {
        return await fetch(url, {
            ...init,
            signal: AbortSignal.timeout(SHARED_FETCH_TIMEOUT_MS)
        });
    } catch {
        return undefined;
    }
}

async function mirrorGameToKv(env: MqWorkerEnv, game: MasteryQuestGameRecord): Promise<void> {
    const ttl = game.status === 'ACTIVE' ? 60 * 60 * 24 : 60 * 60;
    await env.MQ_KV.put(gameKvKey(game.gameId), JSON.stringify(game), { expirationTtl: ttl });
}

async function tryMirrorGameToShared(env: MqWorkerEnv, game: MasteryQuestGameRecord): Promise<void> {
    await fetchShared(`${sharedStateBase(env)}/state?gameId=${encodeURIComponent(game.gameId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameRecord: game })
    });
}

export async function loadGame(env: MqWorkerEnv, gameId: string): Promise<MasteryQuestGameRecord | null> {
    const started = Date.now();
    let shared: MasteryQuestGameRecord | null = null;
    const res = await fetchShared(`${sharedStateBase(env)}/state?gameId=${encodeURIComponent(gameId)}`);
    if (!res) {
        mqWarn(gameId, 'loadGame_shared_unreachable', { ms: Date.now() - started });
    } else if (res.ok) {
        const data = (await res.json()) as { gameRecord?: MasteryQuestGameRecord };
        shared = data.gameRecord ?? null;
    }

    if (shared) {
        mqLog(gameId, 'loadGame_ok', { source: 'shared', ms: Date.now() - started });
        return shared;
    }

    const kvRaw = await env.MQ_KV.get(gameKvKey(gameId));
    if (kvRaw) {
        const kv = JSON.parse(kvRaw) as MasteryQuestGameRecord;
        mqLog(gameId, 'loadGame_ok', { source: 'kv', ms: Date.now() - started });
        void tryMirrorGameToShared(env, kv);
        return kv;
    }

    mqWarn(gameId, 'loadGame_miss', { ms: Date.now() - started });
    return null;
}

export async function saveGame(
    env: MqWorkerEnv,
    game: MasteryQuestGameRecord,
    expectedLastUpdateAt?: number
): Promise<number> {
    const started = Date.now();
    const res = await fetchShared(
        `${sharedStateBase(env)}/state?gameId=${encodeURIComponent(game.gameId)}`,
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gameRecord: game, expectedLastUpdateAt })
        }
    );
    if (!res) {
        mqWarn(game.gameId, 'saveGame_shared_unreachable', { ms: Date.now() - started });
    }

    if (res?.status === 409) {
        mqWarn(game.gameId, 'saveGame_conflict', { ms: Date.now() - started });
        throw new Error('VERSION_CONFLICT');
    }
    if (res?.ok) {
        const data = (await res.json()) as { lastUpdateAt?: number };
        const ts = data.lastUpdateAt ?? Date.now();
        game.lastUpdateAt = ts;
        await mirrorGameToKv(env, game);
        mqLog(game.gameId, 'saveGame_ok', { ms: Date.now() - started });
        return ts;
    }

    if (!isLocalWorkerDev(env)) {
        throw new Error(`Shared state worker save failed (status=${res?.status ?? 'unreachable'})`);
    }

    game.lastUpdateAt = Date.now();
    await mirrorGameToKv(env, game);
    mqLog(game.gameId, 'saveGame_kv_ok', { ms: Date.now() - started });
    return game.lastUpdateAt;
}

export async function saveGameWithRetry(
    env: MqWorkerEnv,
    game: MasteryQuestGameRecord,
    maxAttempts = 5
): Promise<number> {
    let lastError: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
            return await saveGame(env, game, game.lastUpdateAt);
        } catch (e) {
            lastError = e;
            if (!String(e).includes('VERSION_CONFLICT') || attempt === maxAttempts - 1) throw e;
            const fresh = await loadGame(env, game.gameId);
            if (!fresh) throw e;
            // Never let a stale presence/subscribe snapshot wipe openings or chat.
            const mq = preferRicherMq(game.mq, fresh.mq);
            Object.assign(game, { ...fresh, mq, lastUpdateAt: fresh.lastUpdateAt });
            mqWarn(game.gameId, 'saveGame_conflict_retry', { attempt: attempt + 1 });
        }
    }
    throw lastError;
}
