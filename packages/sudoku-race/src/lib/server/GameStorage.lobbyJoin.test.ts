import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameStorage } from './GameStorage';
import { createNewGameRecord } from '#lib/game/lifecycle/createGameRecord.js';
import { activateGameFromLobby } from '#lib/game/lifecycle/startFromLobby.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import type { GameRecord } from '#lib/game/types.js';

const GAME_ID = 'sudoku-lobby-join';
const GAME_KEY = `sudoku_race_game:${GAME_ID}`;

const defaultSettings = {
    playMode: 'competitive' as const,
    difficulty: 'easy' as const,
    gridSize: 9 as const,
    allowValidation: true,
    showValidationReasons: false,
    allowPencilMarks: true,
            allowCellNotes: false
};

function pendingGame(lastUpdateAt: number, maxPlayers = 3): GameRecord {
    const game = createNewGameRecord(GAME_ID, 'Host', maxPlayers, PLAYER_COLORS, defaultSettings);
    game.lastUpdateAt = lastUpdateAt;
    return game;
}

function activeGame(lastUpdateAt: number, maxPlayers = 3): GameRecord {
    const game = pendingGame(lastUpdateAt - 1000, maxPlayers);
    game.players[1] = { ...game.players[1]!, name: 'Player2' };
    game.players[2] = { ...game.players[2]!, name: 'Player3' };
    activateGameFromLobby(game, lastUpdateAt);
    game.lastUpdateAt = lastUpdateAt;
    return game;
}

type StorageInternals = {
    kv: { get: <T>(key: string) => Promise<T | null>; put: (key: string, value: unknown) => Promise<void> };
    remote: {
        loadGame: (id: string) => Promise<GameRecord | null>;
        saveGame: (id: string, game: GameRecord, expected?: number) => Promise<GameRecord>;
        deleteGame: (id: string) => Promise<void>;
    };
};

function internals(storage: GameStorage): StorageInternals {
    return storage as unknown as StorageInternals;
}

describe('GameStorage lobby join', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('loadLobbyGame returns newer DO ACTIVE over stale KV PENDING', async () => {
        const now = Date.now();
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const { kv, remote } = internals(storage);

        vi.spyOn(kv, 'get').mockResolvedValue(pendingGame(now - 5000));
        vi.spyOn(remote, 'loadGame').mockResolvedValue(activeGame(now));

        const game = await storage.loadLobbyGame(GAME_ID);
        expect(game?.status).toBe('ACTIVE');
        expect(game?.lastUpdateAt).toBe(now);
    });

    it('loadLobbyGame keeps KV PENDING when DO ACTIVE is older', async () => {
        const now = Date.now();
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const { kv, remote } = internals(storage);

        vi.spyOn(kv, 'get').mockResolvedValue(pendingGame(now));
        vi.spyOn(remote, 'loadGame').mockResolvedValue(activeGame(now - 5000));

        const game = await storage.loadLobbyGame(GAME_ID);
        expect(game?.status).toBe('PENDING');
        expect(game?.lastUpdateAt).toBe(now);
    });

    it('saveGame clears DO and skips version lock on lobby activation', async () => {
        const now = Date.now();
        const kvPending = pendingGame(now);
        kvPending.players[1] = { ...kvPending.players[1]!, name: 'Player2' };
        kvPending.players[2] = { ...kvPending.players[2]!, name: 'Player3' };
        const activating = structuredClone(kvPending);
        activateGameFromLobby(activating, now + 1);

        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const { kv, remote } = internals(storage);

        vi.spyOn(kv, 'get').mockResolvedValue(kvPending);
        vi.spyOn(remote, 'loadGame').mockResolvedValue(null);
        const deleteSpy = vi.spyOn(remote, 'deleteGame').mockResolvedValue(undefined);
        const saveSpy = vi.spyOn(remote, 'saveGame').mockImplementation(async (_id, game) => {
            game.lastUpdateAt = now + 2;
            return game;
        });
        const putSpy = vi.spyOn(kv, 'put').mockResolvedValue(undefined);

        await storage.saveGame(activating, now);

        expect(deleteSpy).toHaveBeenCalledWith(GAME_ID);
        expect(saveSpy).toHaveBeenCalledWith(GAME_ID, activating, undefined);
        expect(putSpy).toHaveBeenCalledWith(GAME_KEY, expect.objectContaining({ status: 'ACTIVE' }));
    });

    it('saveGame falls back to KV when worker is unreachable during lobby activation', async () => {
        const now = Date.now();
        const kvPending = pendingGame(now);
        kvPending.players[1] = { ...kvPending.players[1]!, name: 'Player2' };
        const activating = structuredClone(kvPending);
        activateGameFromLobby(activating, now + 1);

        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const { kv, remote } = internals(storage);

        vi.spyOn(kv, 'get').mockResolvedValue(kvPending);
        vi.spyOn(remote, 'deleteGame').mockResolvedValue(undefined);
        vi.spyOn(remote, 'saveGame').mockRejectedValue(
            new Error('[WorkerGameRecordStore] saveGame fetch failed for game sudoku-lobby-join: fetch failed')
        );
        const putSpy = vi.spyOn(kv, 'put').mockResolvedValue(undefined);

        await storage.saveGame(activating, now);

        expect(putSpy).toHaveBeenCalledWith(GAME_KEY, expect.objectContaining({ status: 'ACTIVE' }));
    });
});
