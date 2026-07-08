import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebSocketConfig } from '../platform/config';
import type { BaseMessage } from '../protocol';
import { getLobbyGameId, sendNotification } from './notifications';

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

// ─── sendNotification ─────────────────────────────────────────────────────────

describe('sendNotification', () => {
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

    describe('URL selection', () => {
        it('posts to the production notify URL by default', async () => {
            fetchMock.mockResolvedValue(mockOkResponse(1));
            await sendNotification({ config, gameId: 'game-1', message });
            expect(fetchMock).toHaveBeenCalledWith(
                'https://worker.example.workers.dev/notify',
                expect.objectContaining({ method: 'POST' })
            );
        });

        it('posts to the local notify URL when useLocal is true', async () => {
            fetchMock.mockResolvedValue(mockOkResponse(1));
            await sendNotification({ config, gameId: 'game-1', message, useLocal: true });
            expect(fetchMock).toHaveBeenCalledWith(
                'http://localhost:8787/notify',
                expect.objectContaining({ method: 'POST' })
            );
        });

        it('posts to production when useLocal is explicitly false', async () => {
            fetchMock.mockResolvedValue(mockOkResponse(1));
            await sendNotification({ config, gameId: 'game-1', message, useLocal: false });
            expect(fetchMock).toHaveBeenCalledWith(
                'https://worker.example.workers.dev/notify',
                expect.objectContaining({ method: 'POST' })
            );
        });
    });

    describe('request payload', () => {
        it('sends gameId and message in the request body', async () => {
            fetchMock.mockResolvedValue(mockOkResponse(1));
            await sendNotification({ config, gameId: 'game-1', message });
            const body = JSON.parse(fetchMock.mock.calls[0][1].body);
            expect(body).toEqual({ gameId: 'game-1', message });
        });

        it('sets Content-Type to application/json', async () => {
            fetchMock.mockResolvedValue(mockOkResponse(1));
            await sendNotification({ config, gameId: 'game-1', message });
            expect(fetchMock.mock.calls[0][1].headers).toEqual(
                expect.objectContaining({ 'Content-Type': 'application/json' })
            );
        });
    });

    describe('successful response', () => {
        it('resolves to undefined (does not throw)', async () => {
            fetchMock.mockResolvedValue(mockOkResponse(2));
            await expect(sendNotification({ config, gameId: 'game-1', message })).resolves.toBeUndefined();
        });

        it('does not log an error when sentCount > 0', async () => {
            fetchMock.mockResolvedValue(mockOkResponse(3));
            await sendNotification({ config, gameId: 'game-1', message });
            expect(consoleErrorSpy).not.toHaveBeenCalled();
        });

        it('does not log an error when sentCount is 0', async () => {
            fetchMock.mockResolvedValue(mockOkResponse(0));
            await sendNotification({ config, gameId: 'game-1', message });
            expect(consoleErrorSpy).not.toHaveBeenCalled();
        });
    });

    describe('HTTP error response', () => {
        it('logs an error when worker returns a non-ok status', async () => {
            fetchMock.mockResolvedValue(mockErrorResponse(500, 'Internal Server Error'));
            await sendNotification({ config, gameId: 'game-1', message });
            expect(consoleErrorSpy).toHaveBeenCalledWith('[ERROR]', expect.stringContaining('500'));
        });

        it('does not throw on a non-ok response', async () => {
            fetchMock.mockResolvedValue(mockErrorResponse(503, 'Service Unavailable'));
            await expect(sendNotification({ config, gameId: 'game-1', message })).resolves.toBeUndefined();
        });
    });

    describe('connection errors (should be silent)', () => {
        it('does not log an error for TimeoutError (AbortSignal.timeout)', async () => {
            const err = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
            fetchMock.mockRejectedValue(err);
            await sendNotification({ config, gameId: 'game-1', message });
            expect(consoleErrorSpy).not.toHaveBeenCalled();
        });

        it('does not log an error for AbortError', async () => {
            const err = Object.assign(new Error('aborted'), { name: 'AbortError' });
            fetchMock.mockRejectedValue(err);
            await sendNotification({ config, gameId: 'game-1', message });
            expect(consoleErrorSpy).not.toHaveBeenCalled();
        });

        it('does not log an error for "fetch failed" message', async () => {
            fetchMock.mockRejectedValue(new Error('fetch failed'));
            await sendNotification({ config, gameId: 'game-1', message });
            expect(consoleErrorSpy).not.toHaveBeenCalled();
        });

        it('does not log an error for UND_ERR_SOCKET', async () => {
            const err = Object.assign(new Error('socket error'), { cause: { code: 'UND_ERR_SOCKET' } });
            fetchMock.mockRejectedValue(err);
            await sendNotification({ config, gameId: 'game-1', message });
            expect(consoleErrorSpy).not.toHaveBeenCalled();
        });

        it('does not throw for any connection error', async () => {
            const err = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
            fetchMock.mockRejectedValue(err);
            await expect(sendNotification({ config, gameId: 'game-1', message })).resolves.toBeUndefined();
        });
    });

    describe('unexpected errors (should be logged)', () => {
        it('logs an error for an unknown Error type', async () => {
            fetchMock.mockRejectedValue(new Error('something unexpected'));
            await sendNotification({ config, gameId: 'game-1', message });
            expect(consoleErrorSpy).toHaveBeenCalledWith(
                '[ERROR]',
                expect.stringContaining('game-1'),
                expect.any(Error)
            );
        });

        it('logs an error for a thrown non-Error value', async () => {
            fetchMock.mockRejectedValue('raw string error');
            await sendNotification({ config, gameId: 'game-1', message });
            expect(consoleErrorSpy).toHaveBeenCalledWith(
                '[ERROR]',
                expect.stringContaining('game-1'),
                'raw string error'
            );
        });

        it('does not throw for unexpected errors', async () => {
            fetchMock.mockRejectedValue(new Error('unexpected'));
            await expect(sendNotification({ config, gameId: 'game-1', message })).resolves.toBeUndefined();
        });
    });
});

// ─── getLobbyGameId ───────────────────────────────────────────────────────────

describe('getLobbyGameId', () => {
    it('prefixes the identifier with "lobby-"', () => {
        expect(getLobbyGameId('galactic-conflict')).toBe('lobby-galactic-conflict');
    });

    it('works for all game identifiers', () => {
        expect(getLobbyGameId('world-conflict')).toBe('lobby-world-conflict');
        expect(getLobbyGameId('fermi-showdown')).toBe('lobby-fermi-showdown');
        expect(getLobbyGameId('depths-and-dragons')).toBe('lobby-depths-and-dragons');
    });
});
