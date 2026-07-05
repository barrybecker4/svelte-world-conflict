import { describe, expect, it } from 'vitest';
import { clearPendingPlayerSeat } from './pendingPlayerDisconnect';

describe('clearPendingPlayerSeat', () => {
    it('clears a named seat while pending', () => {
        const game = {
            status: 'PENDING',
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Guest' }
            ]
        };

        const result = clearPendingPlayerSeat(game, '1', slotIndex => ({
            slotIndex,
            name: '',
            color: '#000',
            isAI: false
        }));

        expect(result.changed).toBe(true);
        expect(result.game.players[1]?.name).toBe('');
    });

    it('ignores disconnects for active games', () => {
        const game = {
            status: 'ACTIVE',
            players: [{ slotIndex: 0, name: 'Host' }]
        };

        const result = clearPendingPlayerSeat(game, '0', slotIndex => ({
            slotIndex,
            name: ''
        }));

        expect(result.changed).toBe(false);
    });
});
