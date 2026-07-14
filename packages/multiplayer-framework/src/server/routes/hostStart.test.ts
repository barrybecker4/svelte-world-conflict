import { describe, expect, it, vi } from 'vitest';
import { createHostStartHandler } from './hostStart';

type TestGame = {
    status: string;
    hostSlotIndex: number;
    players: Array<{ name: string }>;
};

function createGame(overrides: Partial<TestGame> = {}): TestGame {
    return {
        status: 'PENDING',
        hostSlotIndex: 0,
        players: [{ name: 'Host' }],
        ...overrides
    };
}

describe('createHostStartHandler', () => {
    it('starts a pending game when the host posts', async () => {
        const game = createGame();
        const saveGame = vi.fn(async () => undefined);
        const activate = vi.fn((g: TestGame) => {
            g.status = 'ACTIVE';
        });
        const gameStarted = vi.fn(async () => undefined);
        const gameUpdate = vi.fn(async () => undefined);
        const lobbyGameRemoved = vi.fn(async () => undefined);

        const handler = createHostStartHandler({
            createStorage: () => ({
                getGame: async () => game,
                saveGame
            }),
            canStart: g => g.players.some(p => p.name.trim()),
            activate,
            redactGame: (g, slot) => ({ status: g.status, slot }),
            notify: { gameStarted, gameUpdate, lobbyGameRemoved }
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerSlotIndex: 0 })
            }),
            platform: {}
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body).toEqual({ success: true, game: { status: 'ACTIVE', slot: 0 } });
        expect(activate).toHaveBeenCalledOnce();
        expect(saveGame).toHaveBeenCalledWith(game);
        expect(gameStarted).toHaveBeenCalledWith(game);
        expect(gameUpdate).toHaveBeenCalledWith(game);
        expect(lobbyGameRemoved).toHaveBeenCalledWith('g1');
    });

    it('rejects non-host starters', async () => {
        const handler = createHostStartHandler({
            createStorage: () => ({
                getGame: async () => createGame(),
                saveGame: async () => undefined
            }),
            canStart: () => true,
            activate: () => undefined,
            redactGame: g => g,
            notify: {
                gameStarted: async () => undefined,
                gameUpdate: async () => undefined,
                lobbyGameRemoved: async () => undefined
            }
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerSlotIndex: 1 })
            }),
            platform: {}
        });
        const body = await response.json();

        expect(response.status).toBe(403);
        expect(body.error).toBe('Only the host can start the game');
    });

    it('uses notReadyError when canStart fails', async () => {
        const handler = createHostStartHandler({
            createStorage: () => ({
                getGame: async () => createGame(),
                saveGame: async () => undefined
            }),
            canStart: () => false,
            activate: () => undefined,
            redactGame: g => g,
            notReadyError: 'Waiting for all players',
            notify: {
                gameStarted: async () => undefined,
                gameUpdate: async () => undefined,
                lobbyGameRemoved: async () => undefined
            }
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerSlotIndex: 0 })
            }),
            platform: {}
        });
        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.error).toBe('Waiting for all players');
    });

    it('calls onStarted after save', async () => {
        const game = createGame();
        const onStarted = vi.fn(async () => undefined);
        const handler = createHostStartHandler({
            createStorage: () => ({
                getGame: async () => game,
                saveGame: async () => undefined
            }),
            canStart: () => true,
            activate: g => {
                g.status = 'ACTIVE';
            },
            redactGame: g => g,
            onStarted,
            notify: {
                gameStarted: async () => undefined,
                gameUpdate: async () => undefined,
                lobbyGameRemoved: async () => undefined
            }
        });

        await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerSlotIndex: 0 })
            }),
            platform: { kv: true }
        });

        expect(onStarted).toHaveBeenCalledWith({ game, platform: { kv: true } });
    });
});
