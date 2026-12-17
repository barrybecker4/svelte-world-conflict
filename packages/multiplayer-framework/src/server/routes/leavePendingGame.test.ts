import { describe, expect, it, vi } from 'vitest';
import { createLeavePendingGameHandler } from './leavePendingGame';

describe('createLeavePendingGameHandler', () => {
    it('removes a player and dual-channel notifies for pending games', async () => {
        const game = { status: 'PENDING', players: [{ slotIndex: 0, isAI: false }] };
        const removePlayerFromGame = vi.fn(async () => true);
        const loadGame = vi.fn(async () => game);
        const playerLeft = vi.fn(async () => undefined);
        const notifyRosterChange = vi.fn(async () => undefined);

        const handler = createLeavePendingGameHandler({
            createStorage: () => ({ removePlayerFromGame, loadGame }),
            notifyRosterChange,
            playerLeft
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
        expect(notifyRosterChange).toHaveBeenCalledWith(game, false);
    });

    it('skips roster notify when game is not pending', async () => {
        const game = { status: 'ACTIVE' };
        const notifyRosterChange = vi.fn(async () => undefined);
        const playerLeft = vi.fn(async () => undefined);
        const handler = createLeavePendingGameHandler({
            createStorage: () => ({
                removePlayerFromGame: async () => true,
                loadGame: async () => game
            }),
            notifyRosterChange,
            playerLeft
        });

        await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ slotIndex: 0 })
            }),
            platform: {}
        });

        expect(playerLeft).toHaveBeenCalledWith('g1', '0', game);
        expect(notifyRosterChange).not.toHaveBeenCalled();
    });

    it('requires slotIndex', async () => {
        const handler = createLeavePendingGameHandler({
            createStorage: () => ({
                removePlayerFromGame: async () => true,
                loadGame: async () => null
            }),
            notifyRosterChange: async () => undefined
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

    it('deletes and calls onAbandoned when the waiting room is abandoned', async () => {
        const emptyGame = { status: 'PENDING', players: [] as Array<{ slotIndex: number; isAI: boolean }> };
        const removePlayerFromGame = vi.fn(async () => true);
        const loadGame = vi.fn(async () => emptyGame);
        const deleteGame = vi.fn(async () => undefined);
        const onAbandoned = vi.fn(async () => undefined);
        const notifyRosterChange = vi.fn(async () => undefined);
        const playerLeft = vi.fn(async () => undefined);

        const handler = createLeavePendingGameHandler({
            createStorage: () => ({ removePlayerFromGame, loadGame, deleteGame }),
            notifyRosterChange,
            playerLeft,
            isAbandoned: game => !game.players.some(p => !p.isAI),
            onAbandoned
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ slotIndex: 0 })
            }),
            platform: {}
        });

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ success: true, gameDeleted: true });
        expect(deleteGame).toHaveBeenCalledWith('g1');
        expect(onAbandoned).toHaveBeenCalledWith('g1');
        expect(playerLeft).not.toHaveBeenCalled();
        expect(notifyRosterChange).not.toHaveBeenCalled();
    });

    it('notifies roster when a human remains after leave', async () => {
        const game = {
            status: 'PENDING',
            players: [{ slotIndex: 0, isAI: false }]
        };
        const notifyRosterChange = vi.fn(async () => undefined);
        const onAbandoned = vi.fn(async () => undefined);
        const deleteGame = vi.fn(async () => undefined);

        const handler = createLeavePendingGameHandler({
            createStorage: () => ({
                removePlayerFromGame: async () => true,
                loadGame: async () => game,
                deleteGame
            }),
            notifyRosterChange,
            isAbandoned: g => !g.players.some(p => !p.isAI),
            onAbandoned
        });

        await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ slotIndex: 1 })
            }),
            platform: {}
        });

        expect(deleteGame).not.toHaveBeenCalled();
        expect(onAbandoned).not.toHaveBeenCalled();
        expect(notifyRosterChange).toHaveBeenCalledWith(game, false);
    });
});
