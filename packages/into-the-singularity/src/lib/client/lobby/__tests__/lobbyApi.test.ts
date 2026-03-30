import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchGamesList, sortGamesByCreatedAt } from '../lobbyApi';

describe('sortGamesByCreatedAt', () => {
    it('sorts newest first', () => {
        const base = Date.now() - 10000;
        const games = [
            { gameId: 'a', createdAt: base },
            { gameId: 'b', createdAt: base + 5000 },
            { gameId: 'c', createdAt: base + 2000 }
        ];
        const sorted = sortGamesByCreatedAt(games);
        expect(sorted[0].gameId).toBe('b');
        expect(sorted[1].gameId).toBe('c');
        expect(sorted[2].gameId).toBe('a');
    });

    it('does not mutate input', () => {
        const games = [{ gameId: 'a', createdAt: 100 }];
        const sorted = sortGamesByCreatedAt(games);
        expect(sorted).not.toBe(games);
        expect(games[0].gameId).toBe('a');
    });
});

describe('fetchGamesList', () => {
    const originalFetch = globalThis.fetch;

    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        vi.stubGlobal('fetch', originalFetch);
    });

    it('returns error when response is not ok', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: false,
            status: 500,
            json: async () => ({ error: 'Server exploded' })
        } as Response);

        const result = await fetchGamesList();

        expect(result.games).toEqual([]);
        expect(result.error).toBe('Server exploded');
    });

    it('returns status-based error when response is not ok and body has no message', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: false,
            status: 503,
            json: async () => ({})
        } as Response);

        const result = await fetchGamesList();

        expect(result.games).toEqual([]);
        expect(result.error).toBe('Failed to load games (503)');
    });

    it('returns error when response is ok but JSON is invalid', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => {
                throw new SyntaxError('Unexpected token');
            }
        } as unknown as Response);

        const result = await fetchGamesList();

        expect(result.games).toEqual([]);
        expect(result.error).toBe('Invalid JSON from games list');
    });

    it('merges and sorts games when response is ok', async () => {
        const base = Date.now() - 1000;
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                games: [
                    { gameId: 'older', createdAt: base },
                    { gameId: 'newer', createdAt: base + 100 }
                ]
            })
        } as Response);

        const result = await fetchGamesList();

        expect(result.error).toBeNull();
        expect(result.games.map(g => g.gameId)).toEqual(['newer', 'older']);
    });
});
