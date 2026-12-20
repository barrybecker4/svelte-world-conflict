import { describe, expect, it, vi } from 'vitest';
import { createArenaHostStartHandler } from './arenaHostStart';

type Player = { slotIndex: number; name: string; isAI?: boolean };
type Game = {
    status: string;
    players: Player[];
    gameState?: { tick: number };
};

function pendingGame(players: Player[]): Game {
    return { status: 'PENDING', players };
}

describe('createArenaHostStartHandler', () => {
    it('requires playerSlotIndex', async () => {
        const handler = createArenaHostStartHandler({
            createStorage: () => ({
                loadPendingGame: async () => pendingGame([{ slotIndex: 0, name: 'Host' }])
            }),
            startGame: async () => ({ success: false }),
            notifyRosterChange: async () => undefined
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', { method: 'POST', body: '{}' }),
            platform: {}
        });

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'playerSlotIndex is required' });
    });

    it('rejects non-host starters', async () => {
        const handler = createArenaHostStartHandler({
            createStorage: () => ({
                loadPendingGame: async () =>
                    pendingGame([
                        { slotIndex: 0, name: 'Host' },
                        { slotIndex: 1, name: 'Joiner' }
                    ])
            }),
            startGame: async () => ({ success: false }),
            notifyRosterChange: async () => undefined
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerSlotIndex: 1 })
            }),
            platform: {}
        });

        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ error: 'Only the host can start the game' });
    });

    it('starts when host calls and dual-channel notifies', async () => {
        const started: Game = {
            status: 'ACTIVE',
            players: [{ slotIndex: 0, name: 'Host' }],
            gameState: { tick: 0 }
        };
        const notifyRosterChange = vi.fn(async () => undefined);
        const startGame = vi.fn(async () => ({
            success: true as const,
            gameState: started.gameState,
            game: started
        }));

        const handler = createArenaHostStartHandler({
            createStorage: () => ({
                loadPendingGame: async () =>
                    pendingGame([
                        { slotIndex: 0, name: 'Bot', isAI: true },
                        { slotIndex: 1, name: 'Host' }
                    ])
            }),
            startGame,
            notifyRosterChange
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerSlotIndex: 1 })
            }),
            platform: {}
        });

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ success: true, gameState: { tick: 0 } });
        expect(startGame).toHaveBeenCalled();
        expect(notifyRosterChange).toHaveBeenCalledWith(started, true);
    });

    it.each([0, 2])('only the transferred host may fill open seats with AI (slot %i)', async slot => {
        const game = {
            ...pendingGame([
                { slotIndex: 0, name: 'Replacement' },
                { slotIndex: 2, name: 'Next host' }
            ]),
            pendingConfiguration: {
                hostSlotIndex: 2,
                playerSlots: [
                    { slotIndex: 0, type: 'Set' },
                    { slotIndex: 1, type: 'Open' },
                    { slotIndex: 2, type: 'Set' }
                ]
            }
        };
        const startGame = vi.fn(async () => ({ success: true, game: { ...game, status: 'ACTIVE' } }));
        const handler = createArenaHostStartHandler({
            createStorage: () => ({ loadPendingGame: async () => game }),
            startGame,
            notifyRosterChange: async () => undefined
        });
        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerSlotIndex: slot })
            }),
            platform: {}
        });
        expect(response.status).toBe(slot === 2 ? 200 : 403);
        expect(startGame).toHaveBeenCalledTimes(slot === 2 ? 1 : 0);
    });

    it('lets canStartGame widen who may start', async () => {
        const startGame = vi.fn(async () => ({ success: true, game: { status: 'ACTIVE', players: [] } }));
        const handler = createArenaHostStartHandler({
            createStorage: () => ({
                loadPendingGame: async () =>
                    pendingGame([
                        { slotIndex: 0, name: 'Host' },
                        { slotIndex: 1, name: 'Joiner' }
                    ])
            }),
            startGame,
            notifyRosterChange: async () => undefined,
            canStartGame: (_game, slot) => slot === 1
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerSlotIndex: 1 })
            }),
            platform: {}
        });

        expect(response.status).toBe(200);
        expect(startGame).toHaveBeenCalledOnce();
    });
});
