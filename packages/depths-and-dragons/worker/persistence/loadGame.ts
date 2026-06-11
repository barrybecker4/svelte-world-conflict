import { normalizeGameRecord } from '@dnd/game-core/game/normalizeGameRecord';
import type { GameRecord } from '@dnd/game-core/types';
import type { DndWorkerEnv } from '../env';
import { dndLog, dndWarn } from '../dndLog';
import { sharedStateBase } from './gameKeys';
import { loadGameFromKv, tryMirrorGameToShared } from './mirrorGame';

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

function logLoadOk(
    gameId: string,
    game: GameRecord,
    source: 'shared' | 'kv' | 'merged',
    started: number
): GameRecord {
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
    return logLoadOk(gameId, game, source, started);
}
