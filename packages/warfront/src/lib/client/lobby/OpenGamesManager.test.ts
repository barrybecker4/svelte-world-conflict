import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { get } from 'svelte/store';
import { logger } from 'multiplayer-framework/shared';
import { OpenGamesManager } from './OpenGamesManager';

vi.mock('$app/navigation', () => ({
    goto: vi.fn()
}));

vi.mock('#lib/client/net/GameApiClient.js', () => ({
    GameApiClient: {
        getOpenGames: vi.fn(),
        joinGame: vi.fn()
    }
}));

vi.mock('#lib/client/stores/clientStorage.js', () => ({
    loadPlayerName: vi.fn(() => 'Commander'),
    saveGameCreator: vi.fn()
}));

import { GameApiClient } from '#lib/client/net/GameApiClient.js';

describe('OpenGamesManager', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.mocked(GameApiClient.getOpenGames).mockResolvedValue({ games: [] });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
        vi.restoreAllMocks();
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
        const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
        vi.mocked(GameApiClient.joinGame).mockRejectedValue(new Error('Join failed'));

        const manager = new OpenGamesManager();
        await manager.joinGame('game-1');

        expect(get(manager.error)).toBe('Join failed');
        expect(errorSpy).toHaveBeenCalled();

        vi.advanceTimersByTime(3000);
        expect(get(manager.error)).toBeNull();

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
                    settings: { arenaId: 'dustbowl' }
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
            gameId: 'wf-75a9cdb9',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 2,
            createdAt: Date.now(),
            players: [{ slotIndex: 0, name: 'Barry' }],
            pendingConfiguration: {
                settings: { arenaId: 'dustbowl' }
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
