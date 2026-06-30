import { describe, expect, it, vi, beforeEach } from 'vitest';
import { GameRoomClient, scheduleStopGameRoom, stopGameRoom } from '../gameRoomClient';

describe('gameRoomClient', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('stopGameRoom does not throw when fetch fails', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')));
        await expect(stopGameRoom('its-test', null)).resolves.toBeUndefined();
    });

    it('scheduleStopGameRoom uses waitUntil when available', () => {
        const waitUntil = vi.fn();
        const platform = {
            context: { waitUntil },
            env: {},
            caches: {} as App.Platform['caches']
        } as unknown as App.Platform;
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
        scheduleStopGameRoom('its-test', platform);
        expect(waitUntil).toHaveBeenCalledTimes(1);
    });

    it('forwardAction posts JSON to /action', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        const client = GameRoomClient.create(null);
        const body = { action: 'time_vote', playerId: 'p1', data: { rate: 2 } };
        const response = await client.forwardAction('its-test', body);

        expect(response.status).toBe(200);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toContain('http://127.0.0.1:8791/action?gameId=its-test');
        expect(init.method).toBe('POST');
        expect(init.body).toBe(JSON.stringify(body));
    });
});
