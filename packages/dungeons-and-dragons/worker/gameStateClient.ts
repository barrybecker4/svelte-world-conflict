import type { GameRecord } from '../src/lib/game/types';
import { repairUntrackedSpellSlotUsage } from '../src/lib/game/bookkeeping/spellSlotBookkeeping';
import type { DndWorkerEnv } from './env';
import { dndLog, dndWarn } from './dndLog';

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
    const game = data.gameRecord ?? null;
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
