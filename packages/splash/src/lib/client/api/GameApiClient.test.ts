import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameApiClient } from './GameApiClient';

describe('GameApiClient', () => {
    beforeEach(() => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(JSON.stringify({ error: 'nope' }), { status: 400 }))
        );
    });

    it('throws the server error message on a failed request', async () => {
        await expect(GameApiClient.getGame('missing')).rejects.toThrow('nope');
    });

    it('throws the fallback when the error body has no message', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response('{}', { status: 500 }))
        );
        await expect(GameApiClient.resign('g1', 0)).rejects.toThrow('Failed to resign');
    });

    it('returns JSON on success', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(JSON.stringify({ games: [{ gameId: 'a' }] }), { status: 200 }))
        );
        await expect(GameApiClient.getOpenGames()).resolves.toEqual({ games: [{ gameId: 'a' }] });
    });
});
