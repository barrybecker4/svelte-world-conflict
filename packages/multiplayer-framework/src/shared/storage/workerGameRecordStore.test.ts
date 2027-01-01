import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    createWorkerGameRecordStore,
    RemoteVersionConflictError,
    WorkerGameRecordStore
} from './workerGameRecordStore';
import type { WebSocketConfig } from '../platform/config';

const config: WebSocketConfig = {
    workerUrl: 'worker.example',
    localHost: 'localhost:8787'
};

describe('WorkerGameRecordStore', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('createWorkerGameRecordStore returns a store instance', () => {
        const store = createWorkerGameRecordStore({ websocketConfig: config, useLocal: false });
        expect(store).toBeInstanceOf(WorkerGameRecordStore);
    });

    it('loadGame returns null on 404', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                status: 404,
                ok: false,
                text: async () => 'missing'
            })
        );

        const store = createWorkerGameRecordStore<{ lastUpdateAt?: number; gameId: string }>({
            websocketConfig: config,
            useLocal: false
        });
        await expect(store.loadGame('g1')).resolves.toBeNull();
    });

    it('saveGame throws RemoteVersionConflictError on 409', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                status: 409,
                ok: false,
                json: async () => ({ expectedLastUpdateAt: 1, actualLastUpdateAt: 2 })
            })
        );

        const store = createWorkerGameRecordStore<{ lastUpdateAt?: number }>({
            websocketConfig: config,
            useLocal: false
        });
        await expect(store.saveGame('g1', { lastUpdateAt: 1 }, 1)).rejects.toBeInstanceOf(
            RemoteVersionConflictError
        );
    });

    it('deleteGame ignores 404', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                status: 404,
                ok: false,
                text: async () => 'missing'
            })
        );

        const store = createWorkerGameRecordStore({ websocketConfig: config, useLocal: false });
        await expect(store.deleteGame('g1')).resolves.toBeUndefined();
    });

    it('deleteGame passes a requested delay to the worker', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ status: 200, ok: true });
        vi.stubGlobal('fetch', fetchMock);

        const store = createWorkerGameRecordStore({ websocketConfig: config, useLocal: false });
        await store.deleteGame('g1', { delayMs: 5000 });
        await store.deleteGame('g2');

        const urls = fetchMock.mock.calls.map(call => new URL(call[0] as string).search);
        expect(urls).toEqual(['?gameId=g1&delayMs=5000', '?gameId=g2']);
    });
});
