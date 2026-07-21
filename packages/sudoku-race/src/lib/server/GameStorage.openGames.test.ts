import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameStorage } from './GameStorage';
import { createNewGameRecord } from '$lib/game/lifecycle/createGameRecord';
import { activateGameFromLobby } from '$lib/game/lifecycle/startFromLobby';
import { PLAYER_COLORS, STALE_GAME_TIMEOUT_MS } from '$lib/game/constants';
import type { GameRecord } from '$lib/game/types';

const GAME_PREFIX = 'sudoku_race_game:';

const defaultSettings = {
    playMode: 'competitive' as const,
    difficulty: 'easy' as const,
    gridSize: 9 as const,
    allowValidation: true,
    showValidationReasons: false,
    allowPencilMarks: true,
            allowCellNotes: false
};

function pendingGame(id: string, host: string, maxPlayers = 3): GameRecord {
    return createNewGameRecord(id, host, maxPlayers, PLAYER_COLORS, defaultSettings);
}

describe('GameStorage.getOpenGames', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('lists PENDING games with open seats from individual game records', async () => {
        const gameA = pendingGame('sudoku-aaa', 'Alice');
        const gameB = pendingGame('sudoku-bbb', 'Bob');
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const kv = (
            storage as unknown as {
                kv: {
                    list: (prefix?: string) => Promise<{ keys: Array<{ name: string }> }>;
                    get: <T>(key: string) => Promise<T | null>;
                };
            }
        ).kv;

        vi.spyOn(kv, 'list').mockResolvedValue({
            keys: [{ name: `${GAME_PREFIX}sudoku-aaa` }, { name: `${GAME_PREFIX}sudoku-bbb` }]
        });
        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === `${GAME_PREFIX}sudoku-aaa`) return gameA;
            if (key === `${GAME_PREFIX}sudoku-bbb`) return gameB;
            return null;
        });

        const open = await storage.getOpenGames();
        expect(open.map(g => g.gameId).sort()).toEqual(['sudoku-aaa', 'sudoku-bbb']);
        expect(open[0]?.players?.[0]?.name).toBeDefined();
    });

    it('prunes PENDING games older than STALE_GAME_TIMEOUT_MS from KV', async () => {
        const fresh = pendingGame('sudoku-fresh', 'Fresh');
        const stale = pendingGame('sudoku-stale', 'Stale');
        stale.createdAt = Date.now() - STALE_GAME_TIMEOUT_MS - 1;

        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const kv = (
            storage as unknown as {
                kv: {
                    list: (prefix?: string) => Promise<{ keys: Array<{ name: string }> }>;
                    get: <T>(key: string) => Promise<T | null>;
                    delete: (key: string) => Promise<void>;
                };
                remote: { deleteGame: (id: string) => Promise<void> };
            }
        ).kv;
        const remote = (storage as unknown as { remote: { deleteGame: (id: string) => Promise<void> } }).remote;

        vi.spyOn(kv, 'list').mockResolvedValue({
            keys: [{ name: `${GAME_PREFIX}sudoku-fresh` }, { name: `${GAME_PREFIX}sudoku-stale` }]
        });
        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === `${GAME_PREFIX}sudoku-fresh`) return fresh;
            if (key === `${GAME_PREFIX}sudoku-stale`) return stale;
            return null;
        });
        const deleteSpy = vi.spyOn(kv, 'delete').mockResolvedValue(undefined);
        vi.spyOn(remote, 'deleteGame').mockResolvedValue(undefined);

        const open = await storage.getOpenGames();

        expect(open.map(g => g.gameId)).toEqual(['sudoku-fresh']);
        expect(deleteSpy).toHaveBeenCalledWith(`${GAME_PREFIX}sudoku-stale`);
    });

    it('excludes ACTIVE games', async () => {
        const active = pendingGame('sudoku-active', 'Host');
        activateGameFromLobby(active, Date.now());
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const kv = (
            storage as unknown as {
                kv: {
                    list: (prefix?: string) => Promise<{ keys: Array<{ name: string }> }>;
                    get: <T>(key: string) => Promise<T | null>;
                };
            }
        ).kv;

        vi.spyOn(kv, 'list').mockResolvedValue({
            keys: [{ name: `${GAME_PREFIX}sudoku-active` }]
        });
        vi.spyOn(kv, 'get').mockResolvedValue(active);

        const open = await storage.getOpenGames();
        expect(open).toEqual([]);
    });

    it('excludes full PENDING games with no empty seats', async () => {
        const full = pendingGame('sudoku-full', 'Host', 2);
        full.players[1] = { ...full.players[1]!, name: 'Guest' };
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const kv = (
            storage as unknown as {
                kv: {
                    list: (prefix?: string) => Promise<{ keys: Array<{ name: string }> }>;
                    get: <T>(key: string) => Promise<T | null>;
                };
            }
        ).kv;

        vi.spyOn(kv, 'list').mockResolvedValue({
            keys: [{ name: `${GAME_PREFIX}sudoku-full` }]
        });
        vi.spyOn(kv, 'get').mockResolvedValue(full);

        const open = await storage.getOpenGames();
        expect(open).toEqual([]);
    });
});
