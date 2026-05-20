import type { ChatMessage, GameRecord } from '../src/lib/game/types';
import { normalizeGameRecord } from '../src/lib/game/normalizeGameRecord';
import { repairUntrackedSpellSlotUsage } from '../src/lib/game/bookkeeping/spellSlotBookkeeping';
import type { DndWorkerEnv } from './env';
import { dndLog, dndWarn } from './dndLog';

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
            pendingImage: local.dnd.pendingImage ?? fresh.dnd.pendingImage
        },
        lastUpdateAt: fresh.lastUpdateAt
    };
}

export async function loadGame(env: DndWorkerEnv, gameId: string): Promise<GameRecord | null> {
    const base = env.SHARED_STATE_WORKER_URL ?? 'http://localhost:8787';
    const started = Date.now();
    const res = await fetch(`${base}/state?gameId=${encodeURIComponent(gameId)}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
    });
    if (res.status === 404) {
        dndWarn(gameId, 'loadGame_miss', { ms: Date.now() - started });
        return null;
    }
    if (!res.ok) {
        dndWarn(gameId, 'loadGame_failed', { status: res.status, ms: Date.now() - started });
        return null;
    }
    const data = (await res.json()) as { gameRecord?: GameRecord };
    const raw = data.gameRecord ?? null;
    const game = raw ? normalizeGameRecord(raw) : null;
    if (game && repairUntrackedSpellSlotUsage(game.dnd.sheets, game.dnd.chatTail)) {
        dndWarn(gameId, 'spell_slots_repaired', {});
        try {
            await saveGame(env, game, game.lastUpdateAt);
        } catch {
            /* repair is best-effort; next GET may retry */
        }
    }
    dndLog(gameId, 'loadGame_ok', { ms: Date.now() - started, status: game?.status });
    return game;
}

export async function saveGame(
    env: DndWorkerEnv,
    game: GameRecord,
    expectedLastUpdateAt?: number
): Promise<number> {
    const started = Date.now();
    const base = env.SHARED_STATE_WORKER_URL ?? 'http://localhost:8787';
    const res = await fetch(`${base}/state?gameId=${encodeURIComponent(game.gameId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameRecord: game, expectedLastUpdateAt })
    });
    if (res.status === 409) {
        dndWarn(game.gameId, 'saveGame_conflict', { ms: Date.now() - started });
        throw new Error('VERSION_CONFLICT');
    }
    if (!res.ok) {
        dndWarn(game.gameId, 'saveGame_failed', { status: res.status, ms: Date.now() - started });
        throw new Error(`saveGame failed: ${res.status}`);
    }
    const data = (await res.json()) as { lastUpdateAt?: number };
    const ts = data.lastUpdateAt ?? Date.now();
    game.lastUpdateAt = ts;
    dndLog(game.gameId, 'saveGame_ok', { ms: Date.now() - started });
    return ts;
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
