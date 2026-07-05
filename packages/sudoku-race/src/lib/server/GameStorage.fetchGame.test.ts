import { describe, it, expect, vi } from 'vitest';
import { GameStorage } from './GameStorage';
import { createNewGameRecord } from '$lib/game/initialState';
import { activateGameFromLobby } from '$lib/game/startFromLobby';
import { PLAYER_COLORS } from '$lib/game/constants';
import type { GameRecord } from '$lib/game/types';

const GAME_ID = 'sudoku-test-fetch';

const defaultSettings = {
    playMode: 'competitive' as const,
    difficulty: 'easy' as const,
    gridSize: 9 as const,
    allowValidation: true,
    allowPencilMarks: true
};

function pendingGame(lastUpdateAt: number): GameRecord {
    const game = createNewGameRecord(GAME_ID, 'Host', 2, PLAYER_COLORS, defaultSettings);
    game.lastUpdateAt = lastUpdateAt;
    return game;
}

function activeGame(lastUpdateAt: number): GameRecord {
    const game = pendingGame(lastUpdateAt - 1000);
    activateGameFromLobby(game, lastUpdateAt);
    game.lastUpdateAt = lastUpdateAt;
    return game;
}

describe('GameStorage.fetchGame', () => {
    it('prefers DO ACTIVE over stale KV PENDING', async () => {
        const now = Date.now();
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const remoteStore = (
            storage as unknown as { remote: { loadGame: (id: string) => Promise<GameRecord | null> } }
        ).remote;
        const kvStore = (storage as unknown as { kv: { get: <T>(key: string) => Promise<T | null> } }).kv;

        vi.spyOn(remoteStore, 'loadGame').mockResolvedValue(activeGame(now));
        vi.spyOn(kvStore, 'get').mockResolvedValue(pendingGame(now - 5000));

        const game = await storage.getGame(GAME_ID);
        expect(game?.status).toBe('ACTIVE');
        expect(game?.lastUpdateAt).toBe(now);
    });

    it('prefers KV PENDING over stale DO ACTIVE when KV is newer', async () => {
        const now = Date.now();
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const remoteStore = (
            storage as unknown as { remote: { loadGame: (id: string) => Promise<GameRecord | null> } }
        ).remote;
        const kvStore = (storage as unknown as { kv: { get: <T>(key: string) => Promise<T | null> } }).kv;

        vi.spyOn(remoteStore, 'loadGame').mockResolvedValue(activeGame(now - 5000));
        vi.spyOn(kvStore, 'get').mockResolvedValue(pendingGame(now));

        const game = await storage.getLobbyGame(GAME_ID);
        expect(game?.status).toBe('PENDING');
        expect(game?.lastUpdateAt).toBe(now);
    });

    it('getGame keeps fresher KV PENDING when DO ACTIVE is older', async () => {
        const now = Date.now();
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const remoteStore = (
            storage as unknown as { remote: { loadGame: (id: string) => Promise<GameRecord | null> } }
        ).remote;
        const kvStore = (storage as unknown as { kv: { get: <T>(key: string) => Promise<T | null> } }).kv;

        vi.spyOn(remoteStore, 'loadGame').mockResolvedValue(activeGame(now - 5000));
        vi.spyOn(kvStore, 'get').mockResolvedValue(pendingGame(now));

        const game = await storage.getGame(GAME_ID);
        expect(game?.status).toBe('PENDING');
        expect(game?.lastUpdateAt).toBe(now);
    });

    it('falls back to KV when DO has no record', async () => {
        const now = Date.now();
        const pending = pendingGame(now);
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const remoteStore = (
            storage as unknown as { remote: { loadGame: (id: string) => Promise<GameRecord | null> } }
        ).remote;
        const kvStore = (storage as unknown as { kv: { get: <T>(key: string) => Promise<T | null> } }).kv;

        vi.spyOn(remoteStore, 'loadGame').mockResolvedValue(null);
        vi.spyOn(kvStore, 'get').mockResolvedValue(pending);

        const game = await storage.getGame(GAME_ID);
        expect(game?.status).toBe('PENDING');
    });
});
