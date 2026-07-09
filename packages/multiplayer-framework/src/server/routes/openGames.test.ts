import { describe, expect, it, vi } from 'vitest';
import { createSimpleOpenGamesHandler, listOpenGamesWithStaleCleanup } from './openGames';

describe('listOpenGamesWithStaleCleanup', () => {
    it('deletes expired games and formats valid rows', async () => {
        const deleteExpired = vi.fn(async () => undefined);
        const now = Date.now();
        const rows = await listOpenGamesWithStaleCleanup({
            games: [
                { gameId: 'a', createdAt: now - 100 },
                { gameId: 'b', createdAt: now - 10_000 }
            ],
            staleTimeoutMs: 1000,
            deleteExpired,
            formatGame: game => ({ id: game.gameId })
        });

        expect(deleteExpired).toHaveBeenCalledWith('b');
        expect(rows).toEqual([{ id: 'a' }]);
    });
});

describe('createSimpleOpenGamesHandler', () => {
    it('wraps games in { games } envelope', async () => {
        const handler = createSimpleOpenGamesHandler({
            createStorage: () => ({
                getOpenGames: async () => [{ gameId: 'g1' }]
            })
        });

        const response = await handler({ platform: {} });
        const body = await response.json();

        expect(body).toEqual({ games: [{ gameId: 'g1' }] });
    });
});
