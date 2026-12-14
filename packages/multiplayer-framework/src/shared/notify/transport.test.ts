import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebSocketConfig } from '../platform/config';
import type { BaseMessage } from '../protocol';
import { postNotification, resolveNotifyUrl } from './transport';

const config: WebSocketConfig = {
    workerUrl: 'https://worker.example.workers.dev',
    localHost: 'localhost:8787'
};

const message: BaseMessage = { type: 'gameUpdate', timestamp: 1000 };

function mockOkResponse(sentCount: number) {
    return {
        ok: true,
        status: 200,
        json: () => Promise.resolve({ sentCount }),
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

describe('resolveNotifyUrl', () => {
    it('appends /notify to the local worker URL from config', () => {
        expect(resolveNotifyUrl({ config, useLocal: true })).toBe('http://localhost:8787/notify');
    });

    it('appends /notify to the production worker URL from config', () => {
        expect(resolveNotifyUrl({ config, useLocal: false })).toBe('https://worker.example.workers.dev/notify');
    });

    it('uses workerUrl override when provided', () => {
        expect(resolveNotifyUrl({ workerUrl: 'http://room-worker:8792' })).toBe('http://room-worker:8792/notify');
    });

    it('strips trailing slash from workerUrl override', () => {
        expect(resolveNotifyUrl({ workerUrl: 'http://room-worker:8792/' })).toBe('http://room-worker:8792/notify');
    });

    it('defaults to local worker when useLocal is omitted under Vite DEV', () => {
        // Models space-war/tank-battle createGameNotifier without explicit useLocal.
        expect(resolveNotifyUrl({ config })).toBe('http://localhost:8787/notify');
    });
});

describe('postNotification', () => {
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

    describe('swallow policy', () => {
        it('does not throw on non-ok HTTP response', async () => {
            fetchMock.mockResolvedValue(mockErrorResponse(500, 'Internal Server Error'));
            await expect(
                postNotification({
                    config,
                    gameId: 'game-1',
                    message,
                    onFailure: 'swallow',
                    retries: 0
                })
            ).resolves.toBeUndefined();
            expect(consoleErrorSpy).toHaveBeenCalledWith('[ERROR]', expect.stringContaining('500'));
        });

        it('does not throw on connection errors', async () => {
            const err = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
            fetchMock.mockRejectedValue(err);
            await expect(
                postNotification({
                    config,
                    gameId: 'game-1',
                    message,
                    onFailure: 'swallow',
                    retries: 0
                })
            ).resolves.toBeUndefined();
            expect(consoleErrorSpy).not.toHaveBeenCalled();
        });

        it('logs unexpected errors without throwing', async () => {
            fetchMock.mockRejectedValue(new Error('something unexpected'));
            await postNotification({
                config,
                gameId: 'game-1',
                message,
                onFailure: 'swallow',
                retries: 0
            });
            expect(consoleErrorSpy).toHaveBeenCalledWith(
                '[ERROR]',
                expect.stringContaining('game-1'),
                expect.any(Error)
            );
        });

        it('retries transient HTTP failures then succeeds', async () => {
            fetchMock.mockResolvedValueOnce(mockErrorResponse(503, 'busy')).mockResolvedValueOnce(mockOkResponse(1));
            await expect(
                postNotification({ config, gameId: 'game-1', message, onFailure: 'swallow', retries: 2 })
            ).resolves.toBeUndefined();
            expect(fetchMock).toHaveBeenCalledTimes(2);
        });
    });

    describe('throw policy', () => {
        it('throws on non-ok HTTP response with status and body', async () => {
            fetchMock.mockResolvedValue(mockErrorResponse(503, 'Service Unavailable'));
            await expect(
                postNotification({
                    workerUrl: 'http://room:8792',
                    gameId: 'game-1',
                    message,
                    onFailure: 'throw',
                    retries: 0
                })
            ).rejects.toThrow('Notify failed (503): Service Unavailable');
            expect(fetchMock).toHaveBeenCalledWith('http://room:8792/notify', expect.any(Object));
        });

        it('rethrows fetch errors', async () => {
            const err = new Error('network down');
            fetchMock.mockRejectedValue(err);
            await expect(
                postNotification({
                    workerUrl: 'http://room:8792',
                    gameId: 'game-1',
                    message,
                    onFailure: 'throw',
                    retries: 0
                })
            ).rejects.toThrow('network down');
        });
    });

    describe('successful response', () => {
        it('resolves after parsing sentCount', async () => {
            fetchMock.mockResolvedValue(mockOkResponse(2));
            await expect(
                postNotification({ config, gameId: 'game-1', message, onFailure: 'swallow' })
            ).resolves.toBeUndefined();
        });

        it('sends gameId and message in the request body', async () => {
            fetchMock.mockResolvedValue(mockOkResponse(1));
            await postNotification({ config, gameId: 'game-1', message, onFailure: 'swallow' });
            const body = JSON.parse(fetchMock.mock.calls[0][1].body);
            expect(body).toEqual({ gameId: 'game-1', message });
        });
    });
});
