import { describe, expect, it, vi } from 'vitest';
import { createTickRoomPagesClient } from './tickRoomPagesClient';

describe('createTickRoomPagesClient transport', () => {
    const baseConfig = {
        internalOrigin: 'https://tank-battle-room.internal',
        serviceBindingEnvKey: 'TANK_BATTLE_ROOM_SERVICE',
        localBaseUrlDefault: 'http://127.0.0.1:8789',
        errorLabel: 'TankBattleRoom'
    } as const;

    it('uses the service binding when configured with a non-local URL', async () => {
        const serviceFetch = vi.fn(async () =>
            Response.json({ gameRecord: { gameId: 'abc', status: 'ACTIVE', lastUpdateAt: 1 } })
        );
        const platform = {
            env: {
                ROOM_WORKER_URL: 'https://tank-battle-room.example.workers.dev',
                TANK_BATTLE_ROOM_SERVICE: { fetch: serviceFetch }
            }
        };

        const client = createTickRoomPagesClient({ platform, ...baseConfig });
        await client.loadGame('abc');

        expect(serviceFetch).toHaveBeenCalledOnce();
        const request = serviceFetch.mock.calls[0]![0] as Request;
        expect(request.url).toContain('/state?gameId=abc');
    });

    it('falls back to HTTP when only ROOM_WORKER_URL is configured', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            Response.json({ gameRecord: { gameId: 'abc', status: 'ACTIVE', lastUpdateAt: 1 } })
        );
        const platform = {
            env: { ROOM_WORKER_URL: 'http://127.0.0.1:8789' }
        };

        const client = createTickRoomPagesClient({ platform, ...baseConfig });
        await client.loadGame('abc');

        expect(fetchSpy).toHaveBeenCalled();
        expect(fetchSpy.mock.calls[0]![0]).toBe('http://127.0.0.1:8789/state?gameId=abc');

        fetchSpy.mockRestore();
    });

    it('prefers localhost HTTP over service binding during local dev', async () => {
        const serviceFetch = vi.fn(async () => new Response('ok'));
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            Response.json({ gameRecord: { gameId: 'abc', status: 'ACTIVE', lastUpdateAt: 1 } })
        );
        const platform = {
            env: {
                ROOM_WORKER_URL: 'http://127.0.0.1:8789',
                TANK_BATTLE_ROOM_SERVICE: { fetch: serviceFetch }
            }
        };

        const client = createTickRoomPagesClient({ platform, ...baseConfig });
        await client.loadGame('abc');

        expect(fetchSpy).toHaveBeenCalled();
        expect(serviceFetch).not.toHaveBeenCalled();

        fetchSpy.mockRestore();
    });
});
