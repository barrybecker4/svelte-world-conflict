import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebSocketConfig } from '../platform/config';
import { createRedactedGameWebSocketNotifier } from './createRedactedGameWebSocketNotifier';

const gameUpdate = vi.fn(async () => undefined);
const gameStarted = vi.fn(async () => undefined);
const lobbyGameUpdated = vi.fn(async () => undefined);
const lobbyGameRemoved = vi.fn(async () => undefined);
const lobbyGameCreated = vi.fn(async () => undefined);

vi.mock('./gameNotifier', () => ({
    createGameNotifier: () => ({
        gameUpdate: (...args: unknown[]) => gameUpdate(...args),
        gameStarted: (...args: unknown[]) => gameStarted(...args)
    })
}));

vi.mock('./lobbyNotifier', () => ({
    createLobbyNotifier: () => ({
        lobbyGameCreated: (...args: unknown[]) => lobbyGameCreated(...args),
        lobbyGameUpdated: (...args: unknown[]) => lobbyGameUpdated(...args),
        lobbyGameRemoved: (...args: unknown[]) => lobbyGameRemoved(...args)
    })
}));

vi.mock('../platform/config', async importOriginal => {
    const actual = await importOriginal<typeof import('../platform/config')>();
    return {
        ...actual,
        shouldUseLocalWebSocketWorker: () => false
    };
});

type TestGame = { gameId: string; status: string; seats: number };

const config = { workerUrl: 'https://worker.example' } as WebSocketConfig;

describe('createRedactedGameWebSocketNotifier', () => {
    beforeEach(() => {
        gameUpdate.mockClear();
        gameStarted.mockClear();
        lobbyGameUpdated.mockClear();
        lobbyGameRemoved.mockClear();
        lobbyGameCreated.mockClear();
    });

    it('notifyLobbyRosterChange pending pushes gameUpdate and lobbyGameUpdated', async () => {
        const notifier = createRedactedGameWebSocketNotifier<TestGame, { id: string }>({
            gameIdentifier: 'boggle',
            websocketConfig: config,
            toWire: game => ({ id: game.gameId }),
            toLobbySummary: game => ({
                gameId: game.gameId,
                status: game.status,
                playerCount: game.seats,
                maxPlayers: 4,
                createdAt: 1
            })
        });

        const game = { gameId: 'g1', status: 'PENDING', seats: 2 };
        await notifier.notifyLobbyRosterChange(game, false);

        expect(gameUpdate).toHaveBeenCalledWith('g1', { id: 'g1' });
        expect(lobbyGameUpdated).toHaveBeenCalledWith(game);
        expect(gameStarted).not.toHaveBeenCalled();
        expect(lobbyGameRemoved).not.toHaveBeenCalled();
    });

    it('removes a closed room and sends viewers a closure, not a stale pending snapshot', async () => {
        const notifier = createRedactedGameWebSocketNotifier({
            gameIdentifier: 'q-day',
            websocketConfig: config,
            toWire: vi.fn(),
            toLobbySummary: vi.fn()
        });
        await notifier.notifyLobbyClosed('g1');
        expect(lobbyGameRemoved).toHaveBeenCalledWith('g1');
        expect(gameUpdate).toHaveBeenCalledWith('g1', { status: 'CLOSED' });
        expect(gameStarted).not.toHaveBeenCalled();
        expect(lobbyGameUpdated).not.toHaveBeenCalled();
    });

    it('notifyLobbyRosterChange started pushes gameStarted, gameUpdate, lobbyGameRemoved', async () => {
        const notifier = createRedactedGameWebSocketNotifier<TestGame, { id: string }>({
            gameIdentifier: 'boggle',
            websocketConfig: config,
            toWire: game => ({ id: game.gameId }),
            toLobbySummary: game => ({
                gameId: game.gameId,
                status: game.status,
                playerCount: game.seats,
                maxPlayers: 4,
                createdAt: 1
            }),
            wrapStartedPayload: true
        });

        const game = { gameId: 'g1', status: 'ACTIVE', seats: 4 };
        await notifier.notifyLobbyRosterChange(game, true);

        expect(gameStarted).toHaveBeenCalledWith('g1', { gameData: { id: 'g1' } });
        expect(gameUpdate).toHaveBeenCalledWith('g1', { id: 'g1' });
        expect(lobbyGameRemoved).toHaveBeenCalledWith('g1');
        expect(lobbyGameUpdated).not.toHaveBeenCalled();
    });
});
