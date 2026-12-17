import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { get } from 'svelte/store';
import { OpenGamesManager, shouldDropLobbyGameOnJoinError } from './OpenGamesManager';

vi.mock('$app/navigation', () => ({
    goto: vi.fn()
}));

vi.mock('#lib/client/gameController/GameApiClient.js', () => ({
    GameApiClient: {
        getOpenGames: vi.fn(),
        joinGame: vi.fn()
    }
}));

vi.mock('#lib/client/stores/clientStorage.js', () => ({
    loadPlayerName: vi.fn(() => 'Pilot'),
    saveGameCreator: vi.fn()
}));

import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';

describe('shouldDropLobbyGameOnJoinError', () => {
    it('drops started, missing, and full games', () => {
        expect(shouldDropLobbyGameOnJoinError('Game is not accepting new players')).toBe(true);
        expect(shouldDropLobbyGameOnJoinError('Game not found')).toBe(true);
        expect(shouldDropLobbyGameOnJoinError('Game is full')).toBe(true);
        expect(shouldDropLobbyGameOnJoinError('Network error')).toBe(false);
    });
});

describe('OpenGamesManager', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.mocked(GameApiClient.getOpenGames).mockResolvedValue({ games: [] });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    it('destroy is idempotent and clears connection state', async () => {
        const manager = new OpenGamesManager();
        await manager.loadOpenGames();

        manager.destroy();
        manager.destroy();

        expect(get(manager.wsConnected)).toBe(false);
        expect(get(manager.error)).toBeNull();
    });

    it('sets temporary error on join failure', async () => {
        vi.mocked(GameApiClient.joinGame).mockRejectedValue(new Error('Join failed'));

        const manager = new OpenGamesManager();
        await manager.joinGame('game-1');

        expect(get(manager.error)).toBe('Join failed');

        vi.advanceTimersByTime(3000);
        expect(get(manager.error)).toBeNull();

        manager.destroy();
    });

    it('removes a lobby row when join is rejected because the game started', async () => {
        vi.mocked(GameApiClient.getOpenGames)
            .mockResolvedValueOnce({
                games: [
                    {
                        gameId: 'tb-started',
                        status: 'PENDING',
                        createdAt: Date.now(),
                        players: [{ slotIndex: 0, name: 'Host' }],
                        pendingConfiguration: {
                            playerSlots: [
                                { slotIndex: 0, type: 'Set', name: 'Host' },
                                { slotIndex: 1, type: 'Open' }
                            ],
                            settings: { mapId: 'arena-classic' }
                        }
                    }
                ]
            })
            .mockResolvedValue({ games: [] });
        vi.mocked(GameApiClient.joinGame).mockRejectedValue(new Error('Game is not accepting new players'));

        const manager = new OpenGamesManager();
        await manager.loadOpenGames();
        expect(get(manager.games)).toHaveLength(1);

        await manager.joinGame('tb-started');

        expect(get(manager.games).some(g => g.gameId === 'tb-started')).toBe(false);
        expect(GameApiClient.getOpenGames).toHaveBeenCalledTimes(2);

        manager.destroy();
    });

    it('passes color through getSlotInfo', () => {
        const manager = new OpenGamesManager();
        const info = manager.getSlotInfo(
            {
                gameId: 'g1',
                maxPlayers: 6,
                pendingConfiguration: {
                    playerSlots: [{ slotIndex: 0, type: 'Set', name: 'Host' }],
                    settings: { mapId: 'arena-classic' }
                }
            } as never,
            0
        );

        expect(info.color).toBeDefined();
        manager.destroy();
    });

    it('shows an open join slot for player 2 in a 1/2 game', () => {
        const manager = new OpenGamesManager();
        const game = {
            gameId: 'tb-75a9cdb9',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 2,
            createdAt: Date.now(),
            players: [{ slotIndex: 0, name: 'Barry' }],
            pendingConfiguration: {
                settings: { mapId: 'arena-classic' }
            }
        } as never;

        const host = manager.getSlotInfo(game, 0);
        const guest = manager.getSlotInfo(game, 1);

        expect(host.type).toBe('taken');
        expect(host.canJoin).toBe(false);
        expect(guest.type).toBe('open');
        expect(guest.canJoin).toBe(true);

        manager.destroy();
    });
});
