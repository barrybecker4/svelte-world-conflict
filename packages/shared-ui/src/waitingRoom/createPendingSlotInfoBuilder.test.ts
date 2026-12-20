import { describe, expect, it } from 'vitest';
import { createPendingSlotInfoBuilder } from './createPendingSlotInfoBuilder';

const getPlayerColor = (slotIndex: number) => `#color-${slotIndex}`;

const pendingGame = {
    status: 'PENDING',
    players: [] as Array<{ slotIndex: number; name?: string | null }>,
    pendingConfiguration: {
        playerSlots: [
            { slotIndex: 0, type: 'Set', name: 'Host' },
            { slotIndex: 1, type: 'Open' }
        ],
        settings: { mapId: 'arena-classic' }
    }
};

describe('createPendingSlotInfoBuilder', () => {
    const build = createPendingSlotInfoBuilder({ maxPlayers: 6, getPlayerColor });

    it('keeps open slots typed open without Waiting... name override', () => {
        const info = build(pendingGame, 1, { currentPlayerId: 0, currentPlayerName: null });
        expect(info.type).toBe('open');
        expect(info.name).not.toBe('Waiting...');
    });

    it('includes color on slot info', () => {
        const info = build(pendingGame, 1, { currentPlayerId: 0, currentPlayerName: null });
        expect(info.color).toBeTruthy();
    });

    it('surfaces rematch reservedFor on open seats (#480)', () => {
        const rematchGame = {
            ...pendingGame,
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Open', reservedFor: 'Alex' }
                ],
                settings: pendingGame.pendingConfiguration.settings
            }
        };
        const info = build(rematchGame, 1, { currentPlayerId: 0, currentPlayerName: null });
        expect(info).toMatchObject({ type: 'open', name: '', reservedFor: 'Alex', color: '#color-1' });
    });
});
