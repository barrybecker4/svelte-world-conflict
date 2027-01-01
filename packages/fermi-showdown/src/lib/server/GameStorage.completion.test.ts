import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mutateGameRecordWithRetry, RemoteVersionConflictError } from 'multiplayer-framework/shared';
import { GameStorage, VersionConflictError } from './GameStorage';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { activateGameFromLobby } from '#lib/game/startFromLobby.js';
import { acknowledgeReadyToReveal, acknowledgeRevealDwell } from '#lib/game/phases.js';
import { COMPLETED_RETENTION_MS, PLAYER_COLORS } from '#lib/game/constants.js';
import type { GameRecord, Submission } from '#lib/game/types.js';

const GAME_ID = 'fermi-completion';
const GAME_KEY = `fermi_game:${GAME_ID}`;
const SLOTS = [0, 1, 2, 3];

/** KV binding whose reads of the game can lag behind writes, as a remote edge does. */
function createLaggingKv() {
    const values = new Map<string, string>();
    const kv = {
        lagging: false,
        get: async (key: string) => (kv.lagging && key === GAME_KEY ? null : (values.get(key) ?? null)),
        put: async (key: string, value: string) => void values.set(key, value),
        delete: async (key: string) => void values.delete(key),
        list: async () => ({ keys: [] })
    };
    return kv;
}

/** Strongly consistent Shared game-state store with versioned writes and delayed deletes. */
function createSharedStore() {
    const records = new Map<string, { game: GameRecord; expiresAt?: number }>();
    const read = (gameId: string) => {
        const entry = records.get(gameId);
        if (!entry || (entry.expiresAt !== undefined && entry.expiresAt <= Date.now())) return null;
        return structuredClone(entry.game);
    };
    return {
        read,
        loadGame: async (gameId: string) => read(gameId),
        saveGame: async (gameId: string, game: GameRecord, expected?: number) => {
            const current = read(gameId);
            if (expected !== undefined && current && current.lastUpdateAt > expected) {
                throw new RemoteVersionConflictError(expected, current.lastUpdateAt);
            }
            if (current) game.lastUpdateAt = Math.max(Date.now(), current.lastUpdateAt + 1);
            records.set(gameId, { game: structuredClone(game) });
            return game;
        },
        deleteGame: async (gameId: string, options?: { delayMs?: number }) => {
            const entry = records.get(gameId);
            if (entry && options?.delayMs) entry.expiresAt = Date.now() + options.delayMs;
            else records.delete(gameId);
        }
    };
}

/** Four players, one round, everyone looking at the reveal. */
function revealingGame(): GameRecord {
    const now = Date.now();
    const game = createNewGameRecord(GAME_ID, 'Chief', 4, PLAYER_COLORS, 'easy', 1);
    ['Chief', 'Researcher', 'Minion', 'Strategizer'].forEach((name, i) => (game.players[i]!.name = name));
    activateGameFromLobby(game, now);
    for (const slot of SLOTS) {
        const submission: Submission = { guess: 10, low: 1, high: 100, submittedAt: now };
        game.fermi.submissions[String(slot)] = submission;
    }
    game.fermi.phase = 'DISCUSSION';
    for (const slot of SLOTS) acknowledgeReadyToReveal(game, slot, now);
    return game;
}

describe('GameStorage game completion', () => {
    let kv: ReturnType<typeof createLaggingKv>;
    let shared: ReturnType<typeof createSharedStore>;
    let storage: GameStorage;

    beforeEach(async () => {
        vi.useFakeTimers({ now: 1_000_000 });
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
        kv = createLaggingKv();
        shared = createSharedStore();
        storage = GameStorage.create({ env: { FERMI_SHOWDOWN_KV: kv } } as unknown as App.Platform);
        Object.assign((storage as unknown as { remote: object }).remote, shared);
        await shared.saveGame(GAME_ID, revealingGame());
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    async function finishDwelling(slot: number) {
        vi.advanceTimersByTime(1000);
        const outcome = await mutateGameRecordWithRetry<GameRecord>({
            storage,
            gameId: GAME_ID,
            apply: (game, now) =>
                acknowledgeRevealDwell(game, slot, now) ? { ok: true } : { ok: false, reason: 'not revealing' }
        });
        expect(outcome.kind).toBe('success');
    }

    it('serves the final result to every player before KV has propagated it', async () => {
        for (const slot of SLOTS) await finishDwelling(slot);

        kv.lagging = true;
        const game = await storage.loadGame(GAME_ID);

        expect(game?.status).toBe('COMPLETED');
        expect(game?.fermi.phase).toBe('GAME_OVER');
    });

    it('drops the Shared copy after the retention window and keeps KV', async () => {
        for (const slot of SLOTS) await finishDwelling(slot);

        vi.advanceTimersByTime(COMPLETED_RETENTION_MS);

        expect(shared.read(GAME_ID)).toBeNull();
        expect((await storage.loadGame(GAME_ID))?.status).toBe('COMPLETED');
    });

    it('retains the completed record longer than a KV edge cache entry lives', () => {
        expect(COMPLETED_RETENTION_MS).toBeGreaterThan(60_000);
    });

    it('rejects a second completion built from the same stale read', async () => {
        for (const slot of SLOTS.slice(0, 3)) await finishDwelling(slot);
        const first = shared.read(GAME_ID)!;
        const second = shared.read(GAME_ID)!;
        const expected = first.lastUpdateAt;
        vi.advanceTimersByTime(1000);
        acknowledgeRevealDwell(first, 3, Date.now());
        acknowledgeRevealDwell(second, 3, Date.now());

        await storage.saveGame(first, expected);

        await expect(storage.saveGame(second, expected)).rejects.toBeInstanceOf(VersionConflictError);
    });
});
