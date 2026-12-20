import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '#lib/game/types.js';

vi.mock('multiplayer-framework/shared', async importOriginal => {
    const actual = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return {
        ...actual,
        createWorkerGameRecordStore: () => remote
    };
});

const remote = {
    loadGame: vi.fn(),
    saveGame: vi.fn(),
    deleteGame: vi.fn()
};

const kvStore = new Map<string, unknown>();

vi.mock('./KVStorage', () => ({
    KVStorage: class {
        get<T>(key: string) {
            return Promise.resolve((kvStore.get(key) as T) ?? null);
        }
        put(key: string, value: unknown) {
            kvStore.set(key, value);
            return Promise.resolve();
        }
        delete(key: string) {
            kvStore.delete(key);
            return Promise.resolve();
        }
    }
}));

import { GameStorage, roomCodes } from './GameStorage.js';
import { KVStorage } from './KVStorage.js';

function sampleGame(status: GameRecord['status'] = 'ACTIVE'): GameRecord {
    return {
        gameId: 'cc-1',
        status,
        players: [],
        codeCracker: {
            options: {
                positions: 4,
                numColors: 6,
                scoringMode: 'traditional',
                consistencyCheck: false,
                maxGuesses: 8,
                autoScoreSeconds: 10,
                aiThinkDelaySeconds: 2
            },
            secret: [],
            secretLocked: false,
            boards: [],
            winnerSlotIndex: null,
            noWinner: false,
            secretLockedAt: null
        },
        createdAt: 1,
        lastMoveAt: 1,
        lastUpdateAt: 1,
        hostSlotIndex: 0,
        masterSlotIndex: 0
    };
}

describe('GameStorage fail-loud remote I/O', () => {
    it('rethrows when remote load fails', async () => {
        remote.loadGame.mockRejectedValueOnce(new Error('remote down'));
        const storage = new GameStorage(new KVStorage({} as App.Platform));
        await expect(storage.loadGame('cc-1')).rejects.toThrow(/remote down/);
    });

    it('rethrows when active remote save fails', async () => {
        remote.saveGame.mockRejectedValueOnce(new Error('save failed'));
        const storage = new GameStorage(new KVStorage({} as App.Platform));
        await expect(storage.saveGame(sampleGame('ACTIVE'))).rejects.toThrow(/save failed/);
    });

    it('releases an unpublished room code if the first remote save fails', async () => {
        vi.spyOn(roomCodes, 'assign').mockResolvedValue('ABCD');
        const release = vi.spyOn(roomCodes, 'release').mockResolvedValue(undefined);
        remote.saveGame.mockRejectedValueOnce(new Error('save failed'));
        const storage = new GameStorage(new KVStorage({} as App.Platform));
        const game = sampleGame('PENDING');
        await expect(storage.saveGame(game)).rejects.toThrow(/save failed/);
        expect(release).toHaveBeenCalledExactlyOnceWith(game.gameId);
        expect(game.roomCode).toBeUndefined();
        expect(await storage.getOpenGames()).toEqual([]);
    });
});
