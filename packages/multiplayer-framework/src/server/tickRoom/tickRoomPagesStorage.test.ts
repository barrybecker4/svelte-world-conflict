import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError } from '../../shared';
import type { StorageAdapter } from '../storage/StorageAdapter';
import type { TickRoomPagesClient } from './tickRoomPagesClient';
import { createTickRoomPagesStorage, mergeTickRoomLoadRecords } from './tickRoomPagesStorage';

type TestRecord = {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    lastUpdateAt: number;
    gameState?: { ok?: boolean; phase?: string };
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
    records: Map<string, TestRecord>;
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
        resign: vi.fn(async () => undefined),
        notifyRematch: vi.fn(async () => undefined)
    };
    return room;
}

function createFakeRemote(initial?: Map<string, TestRecord>) {
    const records = initial ?? new Map<string, TestRecord>();
    return {
        records,
        deleteGame: vi.fn(async (gameId: string) => {
            records.delete(gameId);
        }),
        saveGame: vi.fn(async (gameId: string, game: TestRecord) => {
            const saved = { ...game, lastUpdateAt: game.lastUpdateAt || Date.now() };
            records.set(gameId, saved);
            return saved;
        }),
        loadGame: vi.fn(async (gameId: string) => records.get(gameId) ?? null)
    };
}

describe('mergeTickRoomLoadRecords', () => {
    it('prefers room ACTIVE over stale KV PENDING', () => {
        const kv: TestRecord = { gameId: '1', status: 'PENDING', lastUpdateAt: 1 };
        const room: TestRecord = {
            gameId: '1',
            status: 'ACTIVE',
            lastUpdateAt: 9,
            gameState: { ok: true }
        };
        expect(mergeTickRoomLoadRecords(kv, null, room, false)).toEqual(room);
    });

    it('prefers remote ACTIVE over stale KV PENDING', () => {
        const kv: TestRecord = { gameId: '1', status: 'PENDING', lastUpdateAt: 1 };
        const remote: TestRecord = {
            gameId: '1',
            status: 'ACTIVE',
            lastUpdateAt: 5,
            gameState: { ok: true }
        };
        expect(mergeTickRoomLoadRecords(kv, remote, null, false)).toEqual(remote);
    });

    it('prefers finished ACTIVE room over playing Shared ACTIVE', () => {
        const remote: TestRecord = {
            gameId: '1',
            status: 'ACTIVE',
            lastUpdateAt: 5,
            gameState: { phase: 'playing' }
        };
        const room: TestRecord = {
            gameId: '1',
            status: 'ACTIVE',
            lastUpdateAt: 9,
            gameState: { phase: 'finished' }
        };
        expect(mergeTickRoomLoadRecords(null, remote, room, false)).toEqual(room);
    });

    it('prefers remote COMPLETED over room ACTIVE', () => {
        const remote: TestRecord = {
            gameId: '1',
            status: 'COMPLETED',
            lastUpdateAt: 8,
            gameState: { phase: 'finished' }
        };
        const room: TestRecord = {
            gameId: '1',
            status: 'ACTIVE',
            lastUpdateAt: 9,
            gameState: { phase: 'playing' }
        };
        expect(mergeTickRoomLoadRecords(null, remote, room, false)).toEqual(remote);
    });

    it('prefers newer PENDING from remote over stale KV', () => {
        const kv: TestRecord = { gameId: '1', status: 'PENDING', lastUpdateAt: 1 };
        const remote: TestRecord = { gameId: '1', status: 'PENDING', lastUpdateAt: 20 };
        expect(mergeTickRoomLoadRecords(kv, remote, null, false)).toEqual(remote);
    });

    it('copies rematchGameId from KV onto finished ACTIVE room snapshot', () => {
        const kv = {
            gameId: '1',
            status: 'ACTIVE' as const,
            lastUpdateAt: 8,
            gameState: { phase: 'finished' },
            rematchGameId: 'rematch-1'
        };
        const room: TestRecord = {
            gameId: '1',
            status: 'ACTIVE',
            lastUpdateAt: 9,
            gameState: { phase: 'finished' }
        };
        expect(mergeTickRoomLoadRecords(kv as TestRecord, null, room, true)).toEqual({
            ...room,
            rematchGameId: 'rematch-1'
        });
    });
});

describe('createTickRoomPagesStorage', () => {
    it('saves PENDING to remote store and KV without starting the room', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remote = createFakeRemote();
        const onAfterSave = vi.fn();
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
            offlineHint: 'start worker',
            onAfterSave
        });

        const game: TestRecord = { gameId: '1', status: 'PENDING', lastUpdateAt: 1 };
        await storage.saveGame(game);

        expect(kv.store.get('g:1')).toMatchObject({ gameId: '1', status: 'PENDING' });
        expect(remote.saveGame).toHaveBeenCalled();
        expect(room.tryStart).not.toHaveBeenCalled();
        expect(onAfterSave).toHaveBeenCalledOnce();
    });

    it('allows a single activation for the claimed lobby version, even when timestamps coincide', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remote = createFakeRemote();
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
            offlineHint: 'start worker'
        });
        const pending: TestRecord = { gameId: '1', status: 'PENDING', lastUpdateAt: 42 };
        await kv.put('g:1', pending);
        remote.records.set('1', pending);
        const active: TestRecord = { ...pending, status: 'ACTIVE', gameState: { ok: true } };
        const saves = await Promise.allSettled([storage.saveGame(active, 42), storage.saveGame({ ...active }, 42)]);
        expect(saves.map(r => r.status)).toEqual(['fulfilled', 'rejected']);
        expect(remote.saveGame).toHaveBeenCalledWith('1', active, 42);
        expect(room.tryStart).toHaveBeenCalledOnce();
        await expect(storage.saveGame({ ...pending }, 42)).rejects.toBeInstanceOf(VersionConflictError);
    });

    it('saves ACTIVE with remote + tryStart and warns path still calls onAfterSave', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remote = createFakeRemote();
        const onAfterSave = vi.fn();
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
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

        expect(remote.saveGame).toHaveBeenCalled();
        expect(room.tryStart).toHaveBeenCalledWith(game);
        expect(onAfterSave).toHaveBeenCalledWith(game, undefined);
    });

    it('saves local ACTIVE to KV only without remote or tryStart', async () => {
        type LocalRecord = TestRecord & { playMode?: 'local' | 'room' };
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remote = createFakeRemote();
        const onAfterSave = vi.fn();
        const storage = createTickRoomPagesStorage<LocalRecord>({
            kv,
            keyPrefix: 'g:',
            roomClient: room as TickRoomPagesClient<LocalRecord>,
            remoteStore: remote as never,
            offlineHint: 'start worker',
            onAfterSave,
            isLocalActive: game => game.playMode === 'local'
        });

        const game: LocalRecord = {
            gameId: '1',
            status: 'ACTIVE',
            lastUpdateAt: 2,
            gameState: { ok: true },
            playMode: 'local'
        };
        await storage.saveGame(game);

        expect(kv.store.get('g:1')).toMatchObject({ playMode: 'local', status: 'ACTIVE' });
        expect(remote.saveGame).not.toHaveBeenCalled();
        expect(room.tryStart).not.toHaveBeenCalled();
        expect(onAfterSave).toHaveBeenCalledWith(game, undefined);

        expect(await storage.ensureRoomStarted('1')).toBe(true);
        expect(room.tryStart).not.toHaveBeenCalled();
    });

    it('on COMPLETED stops room, clears remote store, and calls onAfterSave', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remote = createFakeRemote();
        const onAfterSave = vi.fn();
        await kv.put('g:1', { gameId: '1', status: 'ACTIVE', lastUpdateAt: 1, gameState: { ok: true } });
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
            offlineHint: 'start worker',
            onAfterSave
        });

        const game: TestRecord = { gameId: '1', status: 'COMPLETED', lastUpdateAt: 3 };
        await storage.saveGame(game);

        expect(room.stop).toHaveBeenCalledWith('1');
        expect(remote.deleteGame).toHaveBeenCalledWith('1');
        expect(onAfterSave).toHaveBeenCalledWith(game, 'ACTIVE');
    });

    it('loadGame returns room ACTIVE when KV is still stale PENDING', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remote = createFakeRemote();
        const kvGame: TestRecord = { gameId: '1', status: 'PENDING', lastUpdateAt: 1 };
        const roomGame: TestRecord = {
            gameId: '1',
            status: 'ACTIVE',
            lastUpdateAt: 9,
            gameState: { ok: true }
        };
        await kv.put('g:1', kvGame);
        room.records.set('1', roomGame);
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
            offlineHint: 'start worker'
        });

        await expect(storage.loadGame('1')).resolves.toEqual(roomGame);
        await expect(storage.loadGame('1', { preferRoom: true })).resolves.toEqual(roomGame);
    });

    it('loadGame preferRoom returns room record when KV is ACTIVE', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remote = createFakeRemote();
        const kvGame: TestRecord = { gameId: '1', status: 'ACTIVE', lastUpdateAt: 1, gameState: { ok: true } };
        const roomGame: TestRecord = { gameId: '1', status: 'ACTIVE', lastUpdateAt: 9, gameState: { ok: true } };
        await kv.put('g:1', kvGame);
        room.records.set('1', roomGame);
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
            offlineHint: 'start worker'
        });

        await expect(storage.loadGame('1', { preferRoom: true })).resolves.toEqual(roomGame);
    });

    it('does not probe the room when KV is already COMPLETED and Shared is still ACTIVE', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remoteActive: TestRecord = {
            gameId: '1',
            status: 'ACTIVE',
            lastUpdateAt: 2,
            gameState: { ok: true }
        };
        const remote = createFakeRemote(new Map([['1', remoteActive]]));
        const completed: TestRecord = {
            gameId: '1',
            status: 'COMPLETED',
            lastUpdateAt: 9,
            gameState: { ok: true }
        };
        await kv.put('g:1', completed);
        room.records.set('1', remoteActive);
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
            offlineHint: 'start worker'
        });

        await expect(storage.loadGame('1')).resolves.toEqual(completed);
        await expect(storage.loadGame('1', { preferRoom: true })).resolves.toEqual(completed);
        expect(room.loadGame).not.toHaveBeenCalled();
    });

    it('does not probe the room when Shared is COMPLETED even if KV is still ACTIVE', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remoteCompleted: TestRecord = {
            gameId: '1',
            status: 'COMPLETED',
            lastUpdateAt: 9,
            gameState: { phase: 'finished' }
        };
        const remote = createFakeRemote(new Map([['1', remoteCompleted]]));
        await kv.put('g:1', { gameId: '1', status: 'ACTIVE', lastUpdateAt: 1, gameState: { ok: true } });
        room.records.set('1', { gameId: '1', status: 'ACTIVE', lastUpdateAt: 8, gameState: { ok: true } });
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
            offlineHint: 'start worker'
        });

        await expect(storage.loadGame('1')).resolves.toEqual(remoteCompleted);
        expect(room.loadGame).not.toHaveBeenCalled();
    });

    it('loadPendingGame prefers remote PENDING over KV', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remotePending: TestRecord = { gameId: '1', status: 'PENDING', lastUpdateAt: 50 };
        const remote = createFakeRemote(new Map([['1', remotePending]]));
        await kv.put('g:1', { gameId: '1', status: 'PENDING', lastUpdateAt: 1 });
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
            offlineHint: 'start worker'
        });

        await expect(storage.loadPendingGame('1')).resolves.toEqual(remotePending);
    });

    it('ensureRoomStarted tryStarts when room has no state', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remote = createFakeRemote();
        const game: TestRecord = { gameId: '1', status: 'ACTIVE', lastUpdateAt: 1, gameState: { ok: true } };
        await kv.put('g:1', game);
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
            offlineHint: 'start worker'
        });

        await expect(storage.ensureRoomStarted('1')).resolves.toBe(true);
        expect(room.tryStart).toHaveBeenCalledWith(game);
    });

    it('saveActiveGameToKv throws VersionConflictError on mismatch', async () => {
        const kv = createMemoryKv();
        const room = createFakeRoom();
        const remote = createFakeRemote();
        await kv.put('g:1', { gameId: '1', status: 'ACTIVE', lastUpdateAt: 5 });
        const storage = createTickRoomPagesStorage({
            kv,
            keyPrefix: 'g:',
            roomClient: room,
            remoteStore: remote,
            offlineHint: 'start worker'
        });

        await expect(
            storage.saveActiveGameToKv({ gameId: '1', status: 'ACTIVE', lastUpdateAt: 6 }, 4)
        ).rejects.toBeInstanceOf(VersionConflictError);
    });
});
