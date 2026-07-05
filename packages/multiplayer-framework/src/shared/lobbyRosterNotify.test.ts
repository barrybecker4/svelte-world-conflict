import { beforeEach, describe, expect, it, vi } from 'vitest';
import { notifyLobbyRosterChange } from './lobbyRosterNotify';

describe('notifyLobbyRosterChange', () => {
    const gameState = { gameId: 'g-1', status: 'PENDING', players: [] };
    const gameNotifier = {
        gameUpdate: vi.fn().mockResolvedValue(undefined),
        gameStarted: vi.fn().mockResolvedValue(undefined)
    };
    const lobbyNotifier = {
        lobbyGameUpdated: vi.fn().mockResolvedValue(undefined),
        lobbyGameRemoved: vi.fn().mockResolvedValue(undefined)
    };

    beforeEach(() => {
        gameNotifier.gameUpdate.mockClear();
        gameNotifier.gameStarted.mockClear();
        lobbyNotifier.lobbyGameUpdated.mockClear();
        lobbyNotifier.lobbyGameRemoved.mockClear();
    });

    it('sends gameUpdate and lobbyGameUpdated when game stays pending', async () => {
        await notifyLobbyRosterChange({
            gameId: 'g-1',
            gameState,
            started: false,
            gameNotifier,
            lobbyNotifier
        });

        expect(gameNotifier.gameUpdate).toHaveBeenCalledWith('g-1', gameState);
        expect(lobbyNotifier.lobbyGameUpdated).toHaveBeenCalledWith(gameState);
        expect(gameNotifier.gameStarted).not.toHaveBeenCalled();
        expect(lobbyNotifier.lobbyGameRemoved).not.toHaveBeenCalled();
    });

    it('sends gameStarted, gameUpdate, and lobbyGameRemoved when game starts', async () => {
        const activeState = { ...gameState, status: 'ACTIVE' };

        await notifyLobbyRosterChange({
            gameId: 'g-1',
            gameState: activeState,
            started: true,
            gameNotifier,
            lobbyNotifier
        });

        expect(gameNotifier.gameStarted).toHaveBeenCalledWith('g-1', activeState);
        expect(gameNotifier.gameUpdate).toHaveBeenCalledWith('g-1', activeState);
        expect(lobbyNotifier.lobbyGameRemoved).toHaveBeenCalledWith('g-1');
        expect(lobbyNotifier.lobbyGameUpdated).not.toHaveBeenCalled();
    });
});
