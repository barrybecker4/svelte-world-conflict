import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebSocketConfig } from '../platform/config';
import { createActionSyncGameWebSocketNotifier } from './createActionSyncGameWebSocketNotifier';

const gameUpdate = vi.fn(async () => undefined);
const gameStarted = vi.fn(async () => undefined);
const gameSnapshot = vi.fn(async () => undefined);
const gameAction = vi.fn(async () => undefined);
const notify = vi.fn(async () => undefined);
const lobbyGameUpdated = vi.fn(async () => undefined);
const lobbyGameRemoved = vi.fn(async () => undefined);
const lobbyGameCreated = vi.fn(async () => undefined);

vi.mock('./gameNotifier', () => ({
    createGameNotifier: () => ({
        gameUpdate: (...args: unknown[]) => gameUpdate(...args),
        gameStarted: (...args: unknown[]) => gameStarted(...args),
        gameSnapshot: (...args: unknown[]) => gameSnapshot(...args),
        gameAction: (...args: unknown[]) => gameAction(...args),
        notify: (...args: unknown[]) => notify(...args)
    })
}));

vi.mock('./lobbyNotifier', () => ({
    getLobbyChannelId: (id: string) => `lobby-${id}`,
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

type TestState = { tick: number };
type TestAction = { type: 'tickFrame' };
type TestPlayer = { slotIndex: number; name: string };
type TestGame = { gameId: string; gameState?: TestState; status: string };

const config = { workerUrl: 'https://worker.example' } as WebSocketConfig;

function createNotifier() {
    return createActionSyncGameWebSocketNotifier<TestState, TestAction, TestGame, TestPlayer>({
        gameIdentifier: 'snake',
        websocketConfig: config,
        toLobbySummary: game => ({
            gameId: game.gameId,
            status: game.status,
            playerCount: 1,
            maxPlayers: 4,
            createdAt: 1
        })
    });
}

describe('createActionSyncGameWebSocketNotifier', () => {
    beforeEach(() => {
        gameUpdate.mockClear();
        gameStarted.mockClear();
        gameSnapshot.mockClear();
        gameAction.mockClear();
        notify.mockClear();
        lobbyGameUpdated.mockClear();
        lobbyGameRemoved.mockClear();
        lobbyGameCreated.mockClear();
    });

    it('forwards gameSnapshot and gameAction', async () => {
        const notifier = createNotifier();
        await notifier.gameSnapshot('g1', { tick: 3 }, 3);
        await notifier.gameAction('g1', 4, { type: 'tickFrame' });

        expect(gameSnapshot).toHaveBeenCalledWith('g1', { tick: 3 }, 3);
        expect(gameAction).toHaveBeenCalledWith('g1', 4, { type: 'tickFrame' });
    });

    it('sends additive playerJoined and playerLeft messages', async () => {
        const notifier = createNotifier();
        await notifier.playerJoined('g1', { slotIndex: 0, name: 'A' });
        await notifier.playerLeft('g1', 'p1', { gameId: 'g1' });

        expect(notify).toHaveBeenCalledWith(
            'g1',
            expect.objectContaining({ type: 'playerJoined', player: { slotIndex: 0, name: 'A' } })
        );
        expect(notify).toHaveBeenCalledWith(
            'g1',
            expect.objectContaining({ type: 'playerLeft', playerId: 'p1', gameData: { gameId: 'g1' } })
        );
    });

    it('notifyLobbyRosterChange pending pushes gameUpdate and lobbyGameUpdated with full game', async () => {
        const notifier = createNotifier();
        const game: TestGame = { gameId: 'g1', status: 'PENDING', gameState: { tick: 0 } };
        await notifier.notifyLobbyRosterChange(game, false);

        expect(gameUpdate).toHaveBeenCalledWith('g1', { tick: 0 });
        expect(lobbyGameUpdated).toHaveBeenCalledWith(game);
        expect(gameStarted).not.toHaveBeenCalled();
        expect(lobbyGameRemoved).not.toHaveBeenCalled();
    });

    it('notifyLobbyRosterChange started pushes gameStarted, gameUpdate, lobbyGameRemoved', async () => {
        const notifier = createNotifier();
        const game: TestGame = { gameId: 'g1', status: 'ACTIVE', gameState: { tick: 1 } };
        await notifier.notifyLobbyRosterChange(game, true);

        expect(gameStarted).toHaveBeenCalledWith('g1', { tick: 1 });
        expect(gameUpdate).toHaveBeenCalledWith('g1', { tick: 1 });
        expect(lobbyGameRemoved).toHaveBeenCalledWith('g1');
    });

    it('notifyLobbyRosterChange without gameState pending dual-channels waiting room and lobby', async () => {
        const notifier = createNotifier();
        const game: TestGame = { gameId: 'g1', status: 'PENDING' };
        await notifier.notifyLobbyRosterChange(game, false);

        expect(gameUpdate).toHaveBeenCalledWith('g1', { status: 'PENDING' });
        expect(gameStarted).not.toHaveBeenCalled();
        expect(lobbyGameUpdated).toHaveBeenCalledWith(game);
    });

    it('notifyLobbyRosterChange started without gameState still dual-channels waiting room', async () => {
        const notifier = createNotifier();
        const game: TestGame = { gameId: 'g1', status: 'ACTIVE' };
        await notifier.notifyLobbyRosterChange(game, true);

        expect(gameStarted).toHaveBeenCalledWith('g1', { status: 'ACTIVE' });
        expect(gameUpdate).toHaveBeenCalledWith('g1', { status: 'ACTIVE' });
        expect(lobbyGameRemoved).toHaveBeenCalledWith('g1');
    });

    it('notifies both channels on closure without announcing a start or a joinable room', async () => {
        await createNotifier().notifyLobbyClosed('g1');
        expect(lobbyGameRemoved).toHaveBeenCalledWith('g1');
        expect(gameUpdate).toHaveBeenCalledWith('g1', { status: 'CLOSED' });
        expect(gameStarted).not.toHaveBeenCalled();
        expect(lobbyGameUpdated).not.toHaveBeenCalled();
    });

    it('log-and-rethrows on failure', async () => {
        gameSnapshot.mockRejectedValueOnce(new Error('boom'));
        const notifier = createNotifier();
        await expect(notifier.gameSnapshot('g1', { tick: 1 }, 1)).rejects.toThrow('boom');
    });
});
