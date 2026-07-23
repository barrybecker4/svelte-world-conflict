import { describe, expect, it, vi } from 'vitest';
import { createPendingDisconnectPlayerEventHandler } from './pendingDisconnectPlayerEvent';

type TestGame = {
    status: string;
    players: Array<{ slotIndex: number; name: string; color: string }>;
};

describe('createPendingDisconnectPlayerEventHandler', () => {
    it('clears a pending seat on disconnect and notifies lobby', async () => {
        const game: TestGame = {
            status: 'PENDING',
            players: [{ slotIndex: 0, name: 'Alice', color: 'red' }]
        };
        const saveGame = vi.fn(async () => undefined);
        const notifyLobbyRosterChange = vi.fn(async () => undefined);

        const handler = createPendingDisconnectPlayerEventHandler({
            createStorage: () => ({
                loadGame: async () => game,
                saveGame
            }),
            emptySeatForSlot: (slotIndex, existing) => ({
                slotIndex,
                name: '',
                color: existing.color ?? 'blue'
            }),
            notifyLobbyRosterChange
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'disconnect',
                    playerId: '0',
                    timestamp: Date.now()
                })
            }),
            platform: {}
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body).toEqual({ ok: true });
        expect(saveGame).toHaveBeenCalledOnce();
        expect(notifyLobbyRosterChange).toHaveBeenCalledWith(
            expect.objectContaining({
                players: [{ slotIndex: 0, name: '', color: 'red' }]
            }),
            false
        );
    });

    it('no-ops for non-disconnect events', async () => {
        const saveGame = vi.fn(async () => undefined);
        const handler = createPendingDisconnectPlayerEventHandler({
            createStorage: () => ({
                loadGame: async () => ({
                    status: 'PENDING',
                    players: [{ slotIndex: 0, name: 'Alice' }]
                }),
                saveGame
            }),
            emptySeatForSlot: slotIndex => ({ slotIndex, name: '' }),
            notifyLobbyRosterChange: async () => undefined
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'reconnect',
                    playerId: '0',
                    timestamp: Date.now()
                })
            }),
            platform: {}
        });

        expect(await response.json()).toEqual({ ok: true });
        expect(saveGame).not.toHaveBeenCalled();
    });

    it('requires a gameId', async () => {
        const handler = createPendingDisconnectPlayerEventHandler({
            createStorage: () => ({
                loadGame: async () => null,
                saveGame: async () => undefined
            }),
            emptySeatForSlot: slotIndex => ({ slotIndex, name: '' }),
            notifyLobbyRosterChange: async () => undefined
        });

        const response = await handler({
            params: {},
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ type: 'disconnect', playerId: '0', timestamp: 1 })
            }),
            platform: {}
        });

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Game ID is required' });
    });
});
