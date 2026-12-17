import { beforeEach, describe, expect, it, vi } from 'vitest';
import { notifyLobbyRosterChange } from './lobbyRosterNotify';

describe('notifyLobbyRosterChange', () => {
    const gameState = { gameId: 'g-1', status: 'PENDING', players: [] };
    const callOrder: string[] = [];
    const gameNotifier = {
        gameUpdate: vi.fn(async () => {
            callOrder.push('gameUpdate');
        }),
        gameStarted: vi.fn(async () => {
            callOrder.push('gameStarted');
        })
    };
    const lobbyNotifier = {
        lobbyGameUpdated: vi.fn(async () => {
            callOrder.push('lobbyGameUpdated');
        }),
        lobbyGameRemoved: vi.fn(async () => {
            callOrder.push('lobbyGameRemoved');
        })
    };

    beforeEach(() => {
        callOrder.length = 0;
        gameNotifier.gameUpdate.mockClear();
        gameNotifier.gameStarted.mockClear();
        lobbyNotifier.lobbyGameUpdated.mockClear();
        lobbyNotifier.lobbyGameRemoved.mockClear();
    });

    it('sends lobbyGameUpdated before gameUpdate when game stays pending', async () => {
        await notifyLobbyRosterChange({
            gameId: 'g-1',
            gameState,
            started: false,
            gameNotifier,
            lobbyNotifier
        });

        expect(lobbyNotifier.lobbyGameUpdated).toHaveBeenCalledWith(gameState);
        expect(gameNotifier.gameUpdate).toHaveBeenCalledWith('g-1', gameState);
        expect(gameNotifier.gameStarted).not.toHaveBeenCalled();
        expect(lobbyNotifier.lobbyGameRemoved).not.toHaveBeenCalled();
        expect(callOrder).toEqual(['lobbyGameUpdated', 'gameUpdate']);
    });

    it('sends lobbyGameRemoved before gameStarted/gameUpdate when game starts', async () => {
        const activeState = { ...gameState, status: 'ACTIVE' };

        await notifyLobbyRosterChange({
            gameId: 'g-1',
            gameState: activeState,
            started: true,
            gameNotifier,
            lobbyNotifier
        });

        expect(lobbyNotifier.lobbyGameRemoved).toHaveBeenCalledWith('g-1');
        expect(gameNotifier.gameStarted).toHaveBeenCalledWith('g-1', activeState);
        expect(gameNotifier.gameUpdate).toHaveBeenCalledWith('g-1', activeState);
        expect(lobbyNotifier.lobbyGameUpdated).not.toHaveBeenCalled();
        expect(callOrder).toEqual(['lobbyGameRemoved', 'gameStarted', 'gameUpdate']);
    });
});
