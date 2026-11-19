import { describe, it, expect, vi, beforeEach } from 'vitest';
import { get } from 'svelte/store';
import { WaitingRoomManager } from './WaitingRoomManager';
import type { PendingGameData } from '#lib/game/entities/gameTypes.js';

vi.mock('#lib/client/gameController/GameApiClient.js', () => ({
    GameApiClient: class {
        constructor(_gameId: string) {}
        getGameState = vi.fn();
        startGame = vi.fn();
        leaveGame = vi.fn();
    }
}));

function pendingGame(overrides: Partial<PendingGameData> = {}): PendingGameData {
    return {
        status: 'PENDING',
        players: [{ slotIndex: 0, name: 'Host' }],
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' },
                { slotIndex: 2, type: 'Open' },
                { slotIndex: 3, type: 'Open' }
            ],
            settings: {}
        },
        ...overrides
    } as PendingGameData;
}

describe('WaitingRoomManager', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('setCurrentPlayerId updates slot highlight for the joined player', () => {
        const manager = new WaitingRoomManager('wc-test', null);
        const game = pendingGame({
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Guest' }
            ]
        });
        manager.setInitialGame(game);

        expect(manager.getSlotInfo(game, 1, () => ({ colorStart: '#fff' })).isCurrentPlayer).toBeFalsy();

        manager.setCurrentPlayerId(1);

        expect(manager.getSlotInfo(game, 1, () => ({ colorStart: '#fff' })).isCurrentPlayer).toBe(true);
        expect(manager.getSlotInfo(game, 0, () => ({ colorStart: '#fff' })).isCurrentPlayer).toBeFalsy();
        expect(get(manager.game)?.players).toHaveLength(2);
    });
});
