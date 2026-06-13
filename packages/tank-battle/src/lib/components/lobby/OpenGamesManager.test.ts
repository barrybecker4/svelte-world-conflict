import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { get } from 'svelte/store';
import { OpenGamesManager } from './OpenGamesManager';

vi.mock('$app/navigation', () => ({
    goto: vi.fn()
}));

vi.mock('$lib/client/gameController/GameApiClient', () => ({
    GameApiClient: {
        getOpenGames: vi.fn(),
        joinGame: vi.fn()
    }
}));

vi.mock('$lib/client/stores/clientStorage', () => ({
    loadPlayerName: vi.fn(() => 'Pilot'),
    saveGameCreator: vi.fn()
}));

import { GameApiClient } from '$lib/client/gameController/GameApiClient';

describe('OpenGamesManager', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('window', {
            setInterval: vi.fn(() => 1),
            clearInterval: vi.fn()
        });
        vi.mocked(GameApiClient.getOpenGames).mockResolvedValue({ games: [] });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    it('clears refresh interval on destroy', async () => {
        const manager = new OpenGamesManager();
        await manager.initialize();

        manager.destroy();

        expect(window.clearInterval).toHaveBeenCalled();
        expect(get(manager.error)).toBeNull();
    });

    it('sets temporary error on join failure', async () => {
        vi.mocked(GameApiClient.joinGame).mockRejectedValue(new Error('Join failed'));

        const manager = new OpenGamesManager();
        await manager.joinGameInSlot('game-1', 1);

        expect(get(manager.error)).toBe('Join failed');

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
