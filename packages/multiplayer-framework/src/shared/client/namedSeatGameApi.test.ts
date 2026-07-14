import { describe, expect, it, vi, afterEach } from 'vitest';
import {
    postNamedSeatCreate,
    fetchNamedSeatGameState,
    fetchOpenGames,
    handleApiResponse,
    handleApiResponseRejectingConflict,
    postNamedSeatJoin,
    postJson,
    postNamedSeatStart
} from './namedSeatGameApi';

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('handleApiResponse', () => {
    it('returns JSON on ok', async () => {
        const res = new Response(JSON.stringify({ a: 1 }), { status: 200 });
        await expect(handleApiResponse<{ a: number }>(res, 'op')).resolves.toEqual({ a: 1 });
    });

    it('throws error message from body', async () => {
        const res = new Response(JSON.stringify({ error: 'Nope' }), { status: 400 });
        await expect(handleApiResponse(res, 'op')).rejects.toThrow('Nope');
    });

    it('falls back to Failed to op', async () => {
        const res = new Response('bad', { status: 500 });
        await expect(handleApiResponse(res, 'load game')).rejects.toThrow('Failed to load game');
    });
});

describe('handleApiResponseRejectingConflict', () => {
    it('maps 409 to conflict message', async () => {
        const res = new Response(JSON.stringify({}), { status: 409 });
        await expect(handleApiResponseRejectingConflict(res, 'claim')).rejects.toThrow('Version conflict');
    });
});

describe('named seat CRUD helpers', () => {
    it('fetchOpenGames returns games array', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(new Response(JSON.stringify({ games: [{ id: 'g1' }] }), { status: 200 }))
        );
        await expect(fetchOpenGames<{ id: string }>()).resolves.toEqual([{ id: 'g1' }]);
    });

    it('create / join / start / fetchNamedSeatGameState call expected URLs', async () => {
        const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })));
        vi.stubGlobal('fetch', fetchMock);

        await postNamedSeatCreate({ playerName: 'A' });
        await postNamedSeatJoin('gid', 'B');
        await postNamedSeatStart('gid', 0);
        await fetchNamedSeatGameState('gid', 1);
        await postJson('/api/game/gid/x', { a: 1 }, 'x');

        expect(fetchMock.mock.calls[0]![0]).toBe('/api/game/new');
        expect(fetchMock.mock.calls[1]![0]).toBe('/api/game/gid/join');
        expect(fetchMock.mock.calls[2]![0]).toBe('/api/game/gid/start');
        expect(String(fetchMock.mock.calls[3]![0])).toContain('/api/game/gid?forSlot=1&_=');
        expect(fetchMock.mock.calls[4]![0]).toBe('/api/game/gid/x');
    });
});
