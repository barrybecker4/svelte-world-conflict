import { describe, it, expect, vi } from 'vitest';
import { GameStorage } from './GameStorage';
import { createNewGameRecord } from '$lib/game/initialState';
import { activateGameFromLobby } from '$lib/game/startFromLobby';
import { PLAYER_COLORS } from '$lib/game/constants';
import type { GameRecord } from '$lib/game/types';

const GAME_ID = 'boggle-test-fetch';

function pendingGame(lastUpdateAt: number): GameRecord {
    const game = createNewGameRecord(GAME_ID, 'Host', 2, PLAYER_COLORS, 60_000);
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
        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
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

    it('falls back to KV when DO has no record', async () => {
        const now = Date.now();
        const pending = pendingGame(now);
        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
        const remoteStore = (
            storage as unknown as { remote: { loadGame: (id: string) => Promise<GameRecord | null> } }
        ).remote;
        const kvStore = (storage as unknown as { kv: { get: <T>(key: string) => Promise<T | null> } }).kv;

        vi.spyOn(remoteStore, 'loadGame').mockResolvedValue(null);
        vi.spyOn(kvStore, 'get').mockResolvedValue(pending);

        const game = await storage.getGame(GAME_ID);
        expect(game?.status).toBe('PENDING');
    });

    it('prefers DO ACTIVE over KV ACTIVE with a newer stale timestamp', async () => {
        const now = Date.now();
        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
        const remoteStore = (
            storage as unknown as { remote: { loadGame: (id: string) => Promise<GameRecord | null> } }
        ).remote;
        const kvStore = (storage as unknown as { kv: { get: <T>(key: string) => Promise<T | null> } }).kv;

        vi.spyOn(remoteStore, 'loadGame').mockResolvedValue(activeGame(now));
        vi.spyOn(kvStore, 'get').mockResolvedValue(activeGame(now + 5000));

        const game = await storage.getGame(GAME_ID);
        expect(game?.status).toBe('ACTIVE');
        expect(game?.lastUpdateAt).toBe(now);
    });

    it('getLobbyGame keeps fresher KV PENDING when DO ACTIVE is older', async () => {
        const now = Date.now();
        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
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

    it('getGame prefers KV PENDING roster over stale DO PENDING', async () => {
        const now = Date.now();
        const kvPending = pendingGame(now);
        kvPending.players[1] = { ...kvPending.players[1]!, name: 'Joiner' };

        const doPending = pendingGame(now - 5000);

        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
        const remoteStore = (
            storage as unknown as { remote: { loadGame: (id: string) => Promise<GameRecord | null> } }
        ).remote;
        const kvStore = (storage as unknown as { kv: { get: <T>(key: string) => Promise<T | null> } }).kv;

        vi.spyOn(remoteStore, 'loadGame').mockResolvedValue(doPending);
        vi.spyOn(kvStore, 'get').mockResolvedValue(kvPending);

        const game = await storage.getGame(GAME_ID);
        expect(game?.status).toBe('PENDING');
        expect(game?.players.some((p) => p.name === 'Joiner')).toBe(true);
    });
});
