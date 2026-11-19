import { describe, expect, it } from 'vitest';
import { buildWaitingRoomSlotInfo } from './slotInfo';
import type { PendingGameData } from '#lib/game/entities/gameTypes.js';

const getPlayerColor = (slotIndex: number) => `#color-${slotIndex}`;

function pendingGame(overrides: Partial<PendingGameData> = {}): PendingGameData {
    return {
        gameId: 'game-1',
        status: 'PENDING',
        players: [],
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' }
            ],
            settings: { mapId: 'arena-classic' }
        },
        ...overrides
    } as PendingGameData;
}

describe('buildWaitingRoomSlotInfo', () => {
    it('keeps open slots typed open without Waiting... name override', () => {
        const info = buildWaitingRoomSlotInfo(pendingGame(), 1, {
            currentPlayerId: 0,
            getPlayerColor,
            maxPlayers: 6
        });
        expect(info.type).toBe('open');
        expect(info.name).not.toBe('Waiting...');
    });

    it('includes color on slot info', () => {
        const info = buildWaitingRoomSlotInfo(pendingGame(), 1, {
            currentPlayerId: 0,
            getPlayerColor,
            maxPlayers: 6
        });
        expect(info.color).toBeTruthy();
    });
});
