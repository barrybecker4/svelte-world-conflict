import { afterEach, describe, expect, it, vi } from 'vitest';
import { notifySessionWorker } from './notify';

describe('notifySessionWorker', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('POSTs to SESSION_WORKER_URL/notify and waits for the response', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        await notifySessionWorker(
            { env: { SESSION_WORKER_URL: 'https://mq-session.example' } } as App.Platform,
            'game-1',
            { type: 'gameStarted', slotIndex: 1 }
        );

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(
            'https://mq-session.example/notify',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({
                    gameId: 'game-1',
                    message: { type: 'gameStarted', slotIndex: 1 }
                })
            })
        );
    });

    it('no-ops when SESSION_WORKER_URL is unset', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        await notifySessionWorker({ env: {} } as App.Platform, 'game-1', { type: 'gameUpdate' });

        expect(fetchMock).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalled();
    });
});
