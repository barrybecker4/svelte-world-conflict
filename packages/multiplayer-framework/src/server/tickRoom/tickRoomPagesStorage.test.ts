import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError } from '../../shared';
import type { StorageAdapter } from '../storage/StorageAdapter';
import type { TickRoomPagesClient } from './tickRoomPagesClient';
import { createTickRoomPagesStorage } from './tickRoomPagesStorage';

type TestRecord = {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    lastUpdateAt: number;
    gameState?: { ok: boolean };
};

function createMemoryKv(): StorageAdapter & { store: Map<string, unknown> } {
    const store = new Map<string, unknown>();
    return {
        store,
        async get<T>(key: string) {
            return (store.get(key) as T | undefined) ?? null;
        },
        async put<T>(key: string, value: T) {
            store.set(key, value);
        },
        async delete(key: string) {
            store.delete(key);
        },
        async list() {
            return { keys: [...store.keys()].map(name => ({ name })) };
        },
        getStorageInfo() {
            return { type: 'memory', bindingName: 'test' };
        }
    };
}

function createFakeRoom(): TickRoomPagesClient<TestRecord> & {
    started: TestRecord[];
    stopped: string[];
} {
    const room = {
        started: [] as TestRecord[],
        stopped: [] as string[],
        records: new Map<string, TestRecord>(),
        start: vi.fn(async (game: TestRecord) => {
            room.records.set(game.gameId, game);
            room.started.push(game);
        }),
        tryStart: vi.fn(async (game: TestRecord) => {
            room.records.set(game.gameId, game);
            room.started.push(game);
            return true;
        }),
        loadGame: vi.fn(async (gameId: string) => room.records.get(gameId) ?? null),
        stop: vi.fn(async (gameId: string) => {
            room.stopped.push(gameId);
            room.records.delete(gameId);
        }),
        resign: vi.fn(async () => undefined)
    };
    return room;
}

describe('createTickRoomPagesStorage', () => {
    it('saves PENDING to KV only without starting the room', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const onAfterSave = vi.fn();
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: { deleteGame: vi.fn() },
            offlineHint: 'start worker',
            onAfterSave
        });

        const game: TestRecord = { gameId: '1', status: 'PENDING', lastUpdateAt: 1 };
        await storage.saveGame(game);

        expect(kv.store.get('g:1')).toMatchObject({ gameId: '1', status: 'PENDING' });
        expect(room.tryStart).not.toHaveBeenCalled();
        expect(onAfterSave).toHaveBeenCalledOnce();
    });

    it('saves ACTIVE with tryStart and warns path still calls onAfterSave', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const onAfterSave = vi.fn();
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: { deleteGame: vi.fn() },
            offlineHint: 'start worker',
            onAfterSave
        });

        const game: TestRecord = {
            gameId: '1',
            status: 'ACTIVE',
            lastUpdateAt: 2,
            gameState: { ok: true }
        };
        await storage.saveGame(game);

        expect(room.tryStart).toHaveBeenCalledWith(game);
        expect(onAfterSave).toHaveBeenCalledWith(game, undefined);
    });

    it('on COMPLETED stops room, clears remote store, and calls onAfterSave', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const deleteGame = vi.fn();
        const onAfterSave = vi.fn();
        await kv.put('g:1', { gameId: '1', status: 'ACTIVE', lastUpdateAt: 1, gameState: { ok: true } });
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: { deleteGame },
            offlineHint: 'start worker',
            onAfterSave
        });

        const game: TestRecord = { gameId: '1', status: 'COMPLETED', lastUpdateAt: 3 };
        await storage.saveGame(game);

        expect(room.stop).toHaveBeenCalledWith('1');
        expect(deleteGame).toHaveBeenCalledWith('1');
        expect(onAfterSave).toHaveBeenCalledWith(game, 'ACTIVE');
    });

    it('loadGame preferRoom returns room record when present', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const kvGame: TestRecord = { gameId: '1', status: 'ACTIVE', lastUpdateAt: 1, gameState: { ok: true } };
        const roomGame: TestRecord = { gameId: '1', status: 'ACTIVE', lastUpdateAt: 9, gameState: { ok: true } };
        await kv.put('g:1', kvGame);
        room.records.set('1', roomGame);
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: { deleteGame: vi.fn() },
            offlineHint: 'start worker'
        });

        await expect(storage.loadGame('1')).resolves.toEqual(kvGame);
        await expect(storage.loadGame('1', { preferRoom: true })).resolves.toEqual(roomGame);
    });

    it('ensureRoomStarted tryStarts when room has no state', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const game: TestRecord = { gameId: '1', status: 'ACTIVE', lastUpdateAt: 1, gameState: { ok: true } };
        await kv.put('g:1', game);
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: { deleteGame: vi.fn() },
            offlineHint: 'start worker'
        });

        await expect(storage.ensureRoomStarted('1')).resolves.toBe(true);
        expect(room.tryStart).toHaveBeenCalledWith(game);
    });

    it('saveActiveGameToKv throws VersionConflictError on mismatch', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        await kv.put('g:1', { gameId: '1', status: 'ACTIVE', lastUpdateAt: 5 });
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: { deleteGame: vi.fn() },
            offlineHint: 'start worker'
        });

        await expect(
            storage.saveActiveGameToKv({ gameId: '1', status: 'ACTIVE', lastUpdateAt: 6 }, 4)
        ).rejects.toBeInstanceOf(VersionConflictError);
    });
});
