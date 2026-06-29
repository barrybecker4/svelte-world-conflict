import { describe, expect, it, vi, beforeEach } from 'vitest';
import { scheduleStopGameRoom, stopGameRoom } from '../gameRoomClient';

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
});
