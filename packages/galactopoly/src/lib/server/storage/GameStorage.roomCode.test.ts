import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameRecord } from './types';
import { GameStorage, roomCodes } from './GameStorage';
import { GameStateStoreClient } from './GameStateStoreClient';
import { gameRecordToLobbySummary } from '../lobby/lobbySummary';
import { summaryToOpenGame } from '#lib/client/lobby/lobbyState.js';

function memoryStorage() {
    const entries = new Map<string, string>();
    const kv = {
        get: async (key: string) => entries.get(key) ?? null,
        put: async (key: string, value: string) => entries.set(key, value),
        delete: async (key: string) => entries.delete(key)
    };
    return new GameStorage(kv as unknown as App.Platform['env']['GALACTOPOLY_KV']);
}

describe('Galactopoly room codes', () => {
    afterEach(() => vi.restoreAllMocks());

    it('keeps the code on both lobby paths until the strong save activates the game', async () => {
        vi.spyOn(roomCodes, 'assign').mockResolvedValue('ABCD');
        vi.spyOn(roomCodes, 'release').mockResolvedValue(undefined);
        const put = vi.spyOn(GameStateStoreClient.prototype, 'putGameRecord').mockResolvedValue({ lastUpdateAt: 10 });
        const storage = memoryStorage();
        const game: GameRecord = { gameId: 'gp-1', status: 'PENDING', players: [], createdAt: 1, lastUpdateAt: 1 };

        await storage.saveGame(game);
        expect(put).toHaveBeenCalledWith('gp-1', expect.objectContaining({ roomCode: 'ABCD' }));
        expect(summaryToOpenGame(gameRecordToLobbySummary(game)).roomCode).toBe('ABCD');
        expect((await storage.getOpenGames())[0].roomCode).toBe('ABCD');
        expect(roomCodes.release).not.toHaveBeenCalled();

        await storage.saveGameStrong({ ...game, status: 'ACTIVE' }, 10);
        expect(put).toHaveBeenLastCalledWith('gp-1', expect.objectContaining({ status: 'ACTIVE' }), 10);
        expect(roomCodes.release).toHaveBeenCalledWith('gp-1');
        expect(await storage.getOpenGames()).toEqual([]);
    });

    it('rolls back the reservation when a first strong save fails', async () => {
        vi.spyOn(roomCodes, 'assign').mockResolvedValue('ABCD');
        vi.spyOn(roomCodes, 'release').mockResolvedValue(undefined);
        vi.spyOn(GameStateStoreClient.prototype, 'putGameRecord').mockRejectedValue(new Error('save failed'));
        const storage = memoryStorage();
        const game: GameRecord = { gameId: 'gp-2', status: 'PENDING', players: [], createdAt: 1, lastUpdateAt: 1 };

        await expect(storage.saveGameStrong(game)).rejects.toThrow('save failed');
        expect(roomCodes.release).toHaveBeenCalledWith('gp-2');
        expect(await storage.getOpenGames()).toEqual([]);
    });
});
