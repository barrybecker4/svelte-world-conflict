import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { WorkerLoadFailedError, WorkerUnreachableError } from './workerErrors';
import type { GameRecord } from '@dnd/game-core/types';

const minimalGame = (): GameRecord => ({
    gameId: 'dnd-test',
    status: 'ACTIVE',
    hostSlotIndex: 0,
    maxPlayers: 1,
    players: [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false }],
    dnd: {
        scenarioId: 'sunless-citadel',
        sheets: {},
        log: { compressedSummary: '', recentEvents: [] },
        chatTail: []
    },
    createdAt: Date.now(),
    lastUpdateAt: 1000
});

describe('WebSocketWorkerGameRecordStore.loadGame', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('returns null on 404', async () => {
        vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 404 }));
        const store = new WebSocketWorkerGameRecordStore();
        await expect(store.loadGame('dnd-missing')).resolves.toBeNull();
    });

    it('throws WorkerLoadFailedError on 500', async () => {
        vi.mocked(fetch).mockResolvedValue(new Response('err', { status: 500 }));
        const store = new WebSocketWorkerGameRecordStore();
        await expect(store.loadGame('dnd-test')).rejects.toBeInstanceOf(WorkerLoadFailedError);
    });

    it('throws WorkerUnreachableError on connection failure', async () => {
        vi.mocked(fetch).mockRejectedValue(new TypeError('fetch failed'));
        const store = new WebSocketWorkerGameRecordStore();
        await expect(store.loadGame('dnd-test')).rejects.toBeInstanceOf(WorkerUnreachableError);
    });

    it('throws WorkerUnreachableError on AbortSignal timeout', async () => {
        vi.mocked(fetch).mockRejectedValue(
            new DOMException('The operation was aborted due to timeout', 'TimeoutError')
        );
        const store = new WebSocketWorkerGameRecordStore();
        await expect(store.loadGame('dnd-test')).rejects.toBeInstanceOf(WorkerUnreachableError);
    });

    it('returns gameRecord from ok response', async () => {
        const game = minimalGame();
        vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ gameRecord: game }), { status: 200 }));
        const store = new WebSocketWorkerGameRecordStore();
        await expect(store.loadGame('dnd-test')).resolves.toEqual(game);
    });
});

describe('WebSocketWorkerGameRecordStore.saveGame', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('throws RemoteVersionConflict on 409', async () => {
        vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 409 }));
        const store = new WebSocketWorkerGameRecordStore();
        const game = minimalGame();
        await expect(store.saveGame('dnd-test', game, 1000)).rejects.toMatchObject({
            name: 'RemoteVersionConflict'
        });
    });

    it('updates lastUpdateAt from response', async () => {
        vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ lastUpdateAt: 5000 }), { status: 200 }));
        const store = new WebSocketWorkerGameRecordStore();
        const game = minimalGame();
        await store.saveGame('dnd-test', game, 1000);
        expect(game.lastUpdateAt).toBe(5000);
    });
});
