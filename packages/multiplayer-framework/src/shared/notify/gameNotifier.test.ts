import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebSocketConfig } from '../platform/config';
import { createGameNotifier } from './gameNotifier';

const config: WebSocketConfig = {
    workerUrl: 'https://worker.example.workers.dev',
    localHost: 'localhost:8787'
};

function mockOkResponse() {
    return {
        ok: true,
        status: 200,
        json: () => Promise.resolve({ sentCount: 1 }),
        text: () => Promise.resolve('')
    } as unknown as Response;
}

function mockErrorResponse(status: number, body: string) {
    return {
        ok: false,
        status,
        text: () => Promise.resolve(body),
        json: () => Promise.resolve({})
    } as unknown as Response;
}

describe('createGameNotifier', () => {
    let fetchMock: ReturnType<typeof vi.fn>;
    let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('swallows failures when using shared worker config', async () => {
        fetchMock.mockResolvedValue(mockErrorResponse(500, 'boom'));
        const notifier = createGameNotifier({ config });
        await expect(notifier.gameUpdate('game-1', { turn: 1 })).resolves.toBeUndefined();
        expect(consoleErrorSpy).toHaveBeenCalledWith('[ERROR]', expect.stringContaining('500'));
    });

    it('throws when workerUrl override returns non-ok', async () => {
        fetchMock.mockResolvedValue(mockErrorResponse(502, 'bad gateway'));
        const notifier = createGameNotifier({
            config,
            workerUrl: 'http://room-worker:8792'
        });
        await expect(notifier.gameAction('game-1', 3, { type: 'tickFrame' })).rejects.toThrow(
            'Notify failed (502): bad gateway'
        );
        expect(fetchMock).toHaveBeenCalledWith('http://room-worker:8792/notify', expect.any(Object));
    });

    it('posts gameSnapshot to room worker notify URL', async () => {
        fetchMock.mockResolvedValue(mockOkResponse());
        const notifier = createGameNotifier({
            config,
            workerUrl: 'http://room-worker:8792'
        });
        await notifier.gameSnapshot('game-1', { score: 0 }, 5);
        const body = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(body.message.type).toBe('gameSnapshot');
        expect(body.message.seq).toBe(5);
    });
});
