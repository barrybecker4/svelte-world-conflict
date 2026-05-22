import type { ChatMessage, GameRecord } from '../src/lib/game/types';
import { normalizeGameRecord } from '../src/lib/game/normalizeGameRecord';
import { repairUntrackedSpellSlotUsage } from '../src/lib/game/bookkeeping/spellSlotBookkeeping';
import { mergePendingImagesByThread } from '../src/lib/game/sceneImageState';
import type { DndWorkerEnv } from './env';
import { dndLog, dndWarn } from './dndLog';

const GAME_KV_PREFIX = 'dnd_game:';

function gameKvKey(gameId: string): string {
    return `${GAME_KV_PREFIX}${gameId}`;
}

function sharedStateBase(env: DndWorkerEnv): string {
    return env.SHARED_STATE_WORKER_URL ?? 'http://localhost:8787';
}

/** Union chat messages by id; prefer local copy when ids collide. */
export function mergeChatTails(fresh: ChatMessage[], local: ChatMessage[]): ChatMessage[] {
    const byId = new Map<string, ChatMessage>();
    for (const m of fresh) byId.set(m.id, m);
    for (const m of local) byId.set(m.id, m);
    return [...byId.values()].sort((a, b) => a.t - b.t);
}

/** Apply worker-owned session state onto a freshly loaded record after VERSION_CONFLICT. */
export function mergeWorkerStateIntoGame(fresh: GameRecord, local: GameRecord): GameRecord {
    return {
        ...fresh,
        players: local.players,
        slotClaims: local.slotClaims ?? fresh.slotClaims,
        connectedSlots: local.connectedSlots ?? fresh.connectedSlots,
        connectedAt: local.connectedAt ?? fresh.connectedAt,
        dnd: {
            ...fresh.dnd,
            sheets: local.dnd.sheets,
            log: local.dnd.log,
            party: local.dnd.party ?? fresh.dnd.party,
            chatTail: mergeChatTails(fresh.dnd.chatTail, local.dnd.chatTail),
            explorationMap: local.dnd.explorationMap ?? fresh.dnd.explorationMap,
            visualRegistry: local.dnd.visualRegistry ?? fresh.dnd.visualRegistry,
            pendingImagesByThread: mergePendingImagesByThread(fresh.dnd, local.dnd),
            pendingImage: undefined
        },
        lastUpdateAt: fresh.lastUpdateAt
    };
}

/** Write the authoritative snapshot to session KV (and best-effort shared state). */
export async function persistGameRecord(env: DndWorkerEnv, game: GameRecord): Promise<void> {
    const normalized = normalizeGameRecord(game);
    await mirrorGameToKv(env, normalized);
    void tryMirrorGameToShared(env, normalized);
}

async function mirrorGameToKv(env: DndWorkerEnv, game: GameRecord): Promise<void> {
    await env.DND_KV.put(gameKvKey(game.gameId), JSON.stringify(game));
}

async function loadGameFromKv(env: DndWorkerEnv, gameId: string): Promise<GameRecord | null> {
    const raw = await env.DND_KV.get(gameKvKey(gameId));
    if (!raw) return null;
    try {
        return normalizeGameRecord(JSON.parse(raw) as GameRecord);
    } catch {
        return null;
    }
}

/** Best-effort: copy KV snapshot into shared state so dev:websocket and session stay aligned. */
async function tryMirrorGameToShared(env: DndWorkerEnv, game: GameRecord): Promise<void> {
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

async function loadGameFromShared(env: DndWorkerEnv, gameId: string): Promise<GameRecord | null> {
    const res = await fetch(`${sharedStateBase(env)}/state?gameId=${encodeURIComponent(gameId)}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
    });
    if (res.status === 404) return null;
    if (!res.ok) {
        dndWarn(gameId, 'loadGame_shared_failed', { status: res.status });
        return null;
    }
    const data = (await res.json()) as { gameRecord?: GameRecord };
    const raw = data.gameRecord ?? null;
    return raw ? normalizeGameRecord(raw) : null;
}

function pickNewerRecord(shared: GameRecord | null, kv: GameRecord | null): GameRecord | null {
    if (shared && kv) {
        const sharedAt = shared.lastUpdateAt ?? 0;
        const kvAt = kv.lastUpdateAt ?? 0;
        return sharedAt >= kvAt ? shared : kv;
    }
    return shared ?? kv;
}

async function finalizeLoadedGame(
    env: DndWorkerEnv,
    gameId: string,
    game: GameRecord,
    source: 'shared' | 'kv' | 'merged',
    started: number
): Promise<GameRecord> {
    if (repairUntrackedSpellSlotUsage(game.dnd.sheets, game.dnd.chatTail)) {
        dndWarn(gameId, 'spell_slots_repaired', {});
        try {
            await saveGame(env, game, game.lastUpdateAt);
        } catch {
            /* repair is best-effort */
        }
    }
    dndLog(gameId, 'loadGame_ok', {
        ms: Date.now() - started,
        status: game.status,
        source
    });
    return game;
}

export async function loadGame(env: DndWorkerEnv, gameId: string): Promise<GameRecord | null> {
    const started = Date.now();
    let shared: GameRecord | null = null;
    try {
        shared = await loadGameFromShared(env, gameId);
    } catch {
        dndWarn(gameId, 'loadGame_shared_unreachable', { ms: Date.now() - started });
    }

    const kv = await loadGameFromKv(env, gameId);
    const game = pickNewerRecord(shared, kv);
    if (!game) {
        dndWarn(gameId, 'loadGame_miss', { ms: Date.now() - started });
        return null;
    }

    if (!shared && kv) {
        void tryMirrorGameToShared(env, kv);
    }

    const source: 'shared' | 'kv' | 'merged' = shared && kv ? 'merged' : shared ? 'shared' : 'kv';
    return finalizeLoadedGame(env, gameId, game, source, started);
}

export async function saveGame(
    env: DndWorkerEnv,
    game: GameRecord,
    expectedLastUpdateAt?: number
): Promise<number> {
    const started = Date.now();
    try {
        const res = await fetch(`${sharedStateBase(env)}/state?gameId=${encodeURIComponent(game.gameId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gameRecord: game, expectedLastUpdateAt })
        });
        if (res.status === 409) {
            dndWarn(game.gameId, 'saveGame_conflict', { ms: Date.now() - started });
            throw new Error('VERSION_CONFLICT');
        }
        if (res.ok) {
            const data = (await res.json()) as { lastUpdateAt?: number };
            const ts = data.lastUpdateAt ?? Date.now();
            game.lastUpdateAt = ts;
            await mirrorGameToKv(env, game);
            dndLog(game.gameId, 'saveGame_ok', { ms: Date.now() - started });
            return ts;
        }
        dndWarn(game.gameId, 'saveGame_shared_failed', { status: res.status, ms: Date.now() - started });
    } catch (e) {
        if (String(e).includes('VERSION_CONFLICT')) throw e;
        dndWarn(game.gameId, 'saveGame_shared_unreachable', { ms: Date.now() - started });
    }

    game.lastUpdateAt = Date.now();
    await mirrorGameToKv(env, game);
    dndLog(game.gameId, 'saveGame_kv_ok', { ms: Date.now() - started });
    return game.lastUpdateAt;
}

/**
 * Optimistic save with merge-on-conflict. Mutates `local` in place with merged server state.
 */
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
