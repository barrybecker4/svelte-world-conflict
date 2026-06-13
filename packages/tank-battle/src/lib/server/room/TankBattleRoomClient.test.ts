import { describe, expect, it, vi } from 'vitest';
import { resolveRoomWorkerFetch } from './TankBattleRoomClient';

describe('resolveRoomWorkerFetch', () => {
    it('uses the service binding when configured', async () => {
        const serviceFetch = vi.fn(async () => new Response('ok'));
        const platform = {
            env: {
                ROOM_WORKER_URL: 'https://tank-battle-room.barrybecker4.workers.dev',
                TANK_BATTLE_ROOM_SERVICE: { fetch: serviceFetch }
            }
        } as unknown as App.Platform;

        const roomFetch = resolveRoomWorkerFetch(platform);
        const request = new Request('https://tank-battle-room.internal/state?gameId=abc');
        await roomFetch(request);

        expect(serviceFetch).toHaveBeenCalledWith(request);
    });

    it('falls back to HTTP when only ROOM_WORKER_URL is configured', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('ok'));
        const platform = {
            env: { ROOM_WORKER_URL: 'http://127.0.0.1:8789' }
        } as App.Platform;

        const roomFetch = resolveRoomWorkerFetch(platform);
        await roomFetch(new Request('https://tank-battle-room.internal/start?gameId=abc', { method: 'POST' }));

        expect(fetchSpy).toHaveBeenCalled();
        const [targetUrl, init] = fetchSpy.mock.calls[0]!;
        expect(targetUrl).toBe('http://127.0.0.1:8789/start?gameId=abc');
        expect((init as RequestInit).method).toBe('POST');

        fetchSpy.mockRestore();
    });

    it('prefers localhost HTTP over service binding during local dev', async () => {
        const serviceFetch = vi.fn(async () => new Response('ok'));
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('ok'));
        const platform = {
            env: {
                ROOM_WORKER_URL: 'http://127.0.0.1:8789',
                TANK_BATTLE_ROOM_SERVICE: { fetch: serviceFetch }
            }
        } as unknown as App.Platform;

        const roomFetch = resolveRoomWorkerFetch(platform);
        await roomFetch(new Request('https://tank-battle-room.internal/state?gameId=abc'));

        expect(fetchSpy).toHaveBeenCalled();
        expect(serviceFetch).not.toHaveBeenCalled();

        fetchSpy.mockRestore();
    });
});
