import { describe, expect, it, vi } from 'vitest';
import { createLeavePendingGameHandler } from './leavePendingGame';

describe('createLeavePendingGameHandler', () => {
    it('removes a player and notifies for pending games', async () => {
        const game = { status: 'PENDING' };
        const removePlayerFromGame = vi.fn(async () => true);
        const loadGame = vi.fn(async () => game);
        const playerLeft = vi.fn(async () => undefined);
        const lobbyGameUpdated = vi.fn(async () => undefined);

        const handler = createLeavePendingGameHandler({
            createStorage: () => ({ removePlayerFromGame, loadGame }),
            notify: { playerLeft, lobbyGameUpdated }
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ slotIndex: 1 })
            }),
            platform: {}
        });

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ success: true });
        expect(removePlayerFromGame).toHaveBeenCalledWith('g1', 1);
        expect(playerLeft).toHaveBeenCalledWith('g1', '1', game);
        expect(lobbyGameUpdated).toHaveBeenCalledWith(game);
    });

    it('skips lobby update when game is not pending', async () => {
        const game = { status: 'ACTIVE' };
        const lobbyGameUpdated = vi.fn(async () => undefined);
        const handler = createLeavePendingGameHandler({
            createStorage: () => ({
                removePlayerFromGame: async () => true,
                loadGame: async () => game
            }),
            notify: {
                playerLeft: async () => undefined,
                lobbyGameUpdated
            }
        });

        await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ slotIndex: 0 })
            }),
            platform: {}
        });

        expect(lobbyGameUpdated).not.toHaveBeenCalled();
    });

    it('requires slotIndex', async () => {
        const handler = createLeavePendingGameHandler({
            createStorage: () => ({
                removePlayerFromGame: async () => true,
                loadGame: async () => null
            }),
            notify: {
                playerLeft: async () => undefined,
                lobbyGameUpdated: async () => undefined
            }
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({})
            }),
            platform: {}
        });

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Slot index required' });
    });
});
