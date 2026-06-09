import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { SessionWorkerCleanup } from './SessionWorkerCleanup';

describe('SessionWorkerCleanup.deleteGameArtifacts', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('sends service auth header when secret is set', async () => {
        vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 200 }));
        const platform = {
            env: {
                SESSION_WORKER_URL: 'http://localhost:8788',
                SERVICE_AUTH_SECRET: 'secret'
            }
        } as App.Platform;

        await SessionWorkerCleanup.deleteGameArtifacts('dnd-test', platform);

        expect(fetch).toHaveBeenCalledWith(
            'http://localhost:8788/internal/game/dnd-test',
            expect.objectContaining({
                method: 'DELETE',
                headers: { 'X-Service-Auth': 'secret' }
            })
        );
    });

    it('does not throw on non-ok response', async () => {
        vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }));
        const platform = { env: { SESSION_WORKER_URL: 'http://localhost:8788' } } as App.Platform;
        await expect(SessionWorkerCleanup.deleteGameArtifacts('dnd-test', platform)).resolves.toBeUndefined();
    });

    it('does not throw on connection error', async () => {
        vi.mocked(fetch).mockRejectedValue(new TypeError('fetch failed'));
        const platform = { env: { SESSION_WORKER_URL: 'http://localhost:8788' } } as App.Platform;
        await expect(SessionWorkerCleanup.deleteGameArtifacts('dnd-test', platform)).resolves.toBeUndefined();
    });
});
