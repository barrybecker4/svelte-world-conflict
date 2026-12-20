import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoomCodeRegistry, createWorkerGameRecordStore } from '../shared';
import * as roomCode from '../shared/lobby/roomCode';
import worker, { SharedGameStateDO, type WorkerEnv } from './index';

const config = { workerUrl: 'worker.example', localHost: '127.0.0.1:8787' };
const registry = createRoomCodeRegistry(config, 'q-day', true);
const games = createWorkerGameRecordStore<{ status: string; lastUpdateAt?: number }>({
    websocketConfig: config,
    useLocal: true
});

// Exercise the actual SQLite constraints and queries through both HTTP clients and the worker.
function createState(db: DatabaseSync): DurableObjectState {
    const kv = new Map<string, unknown>();
    const storage = {
        sql: {
            exec(query: string, ...params: (string | number)[]) {
                const statement = db.prepare(query);
                if (query.startsWith('SELECT')) return { toArray: () => statement.all(...params) };
                return { rowsWritten: statement.run(...params).changes };
            }
        },
        transactionSync<T>(action: () => T) {
            db.exec('BEGIN');
            try {
                const result = action();
                db.exec('COMMIT');
                return result;
            } catch (error) {
                db.exec('ROLLBACK');
                throw error;
            }
        },
        get: async (key: string) => kv.get(key),
        put: async (key: string, value: unknown) => kv.set(key, structuredClone(value)),
        delete: async (key: string) => kv.delete(key)
    };
    return { storage } as unknown as DurableObjectState;
}

describe('room code registry', () => {
    let db: DatabaseSync;
    beforeEach(() => {
        db = new DatabaseSync(':memory:');
        const state = createState(db);
        const shared = new SharedGameStateDO(state, {} as WorkerEnv);
        const env = {
            SHARED_GAME_STATE: { idFromName: (name: string) => name, get: () => shared }
        } as unknown as WorkerEnv;
        vi.stubGlobal(
            'fetch',
            vi.fn((url: string, init?: RequestInit) =>
                worker.fetch(new Request(url, init), env, {} as ExecutionContext)
            )
        );
    });

    afterEach(() => {
        db.close();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('retries collisions and returns the existing reservation on concurrent retries', async () => {
        vi.spyOn(roomCode, 'generateRoomCode')
            .mockReturnValueOnce('ABCD')
            .mockReturnValueOnce('ABCD')
            .mockReturnValue('WXYZ');
        const codes = await Promise.all([registry.assign('a'), registry.assign('b'), registry.assign('a')]);
        expect(codes).toEqual(['ABCD', 'WXYZ', 'ABCD']);
        expect(await registry.resolve('  abcd ')).toBe('a');
        await expect(registry.assign('c')).rejects.toThrow('503');
        expect(await registry.resolve('WXYZ')).toBe('b');
    });

    it('isolates both index directions by package and supports local and production URLs', async () => {
        vi.spyOn(roomCode, 'generateRoomCode').mockReturnValue('ABCD');
        const other = createRoomCodeRegistry(config, 'snake', false);
        await registry.assign('same-id');
        expect(await other.resolve('ABCD')).toBeNull();
        expect(await other.assign('same-id')).toBe('ABCD');
        await registry.release('same-id');
        await registry.release('same-id');
        expect(await registry.resolve('ABCD')).toBeNull();
        expect(await other.resolve('ABCD')).toBe('same-id');
        expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/^http:\/\/127\.0\.0\.1:8787\//), expect.anything());
        expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/worker\.example\//), expect.anything());
    });

    it('expires abandoned reservations without extending them on retries and ignores late release after reuse', async () => {
        vi.spyOn(roomCode, 'generateRoomCode').mockReturnValue('ABCD');
        const now = vi.spyOn(Date, 'now').mockReturnValue(0);
        await registry.assign('old');
        now.mockReturnValue(24 * 60 * 60 * 1000 - 1);
        expect(await registry.assign('old')).toBe('ABCD');
        now.mockReturnValue(24 * 60 * 60 * 1000);
        expect(await registry.resolve('ABCD')).toBeNull();
        expect(await registry.assign('new')).toBe('ABCD');
        await registry.release('old');
        await games.deleteGame('old');
        expect(await registry.resolve('ABCD')).toBe('new');
    });

    it.each(['ACTIVE', 'COMPLETED'])('closes an invitation only after an accepted %s save', async status => {
        const code = await registry.assign('a');
        await games.saveGame('a', { status: 'PENDING', lastUpdateAt: 100 });
        await expect(games.saveGame('a', { status }, 99)).rejects.toThrow('Version conflict');
        expect(await registry.resolve(code)).toBe('a');
        await games.saveGame('a', { status }, 100);
        expect(await registry.resolve(code)).toBeNull();
        await expect(registry.assign('a')).rejects.toThrow('409');
    });

    it('removes the reservation when a pending game is deleted', async () => {
        const code = await registry.assign('a');
        await games.saveGame('a', { status: 'PENDING' });
        await games.deleteGame('a');
        expect(await registry.resolve(code)).toBeNull();
    });

    it('rejects malformed input on both sides and distinguishes worker errors from misses', async () => {
        expect(await registry.resolve('ABCD-123')).toBeNull();
        expect(fetch).not.toHaveBeenCalled();
        expect((await fetch('https://worker.example/room-code?scope=q-day&code=ABCD-123')).status).toBe(400);
        await expect(registry.assign('')).rejects.toThrow('400');
        await expect(createRoomCodeRegistry(config, '', true).assign('a')).rejects.toThrow('400');
        vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 500 }));
        await expect(registry.resolve('ABCD')).rejects.toThrow('500');
    });
});
