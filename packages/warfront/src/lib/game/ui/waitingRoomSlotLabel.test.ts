import { describe, expect, it } from 'vitest';
import type { MatchMode, PendingGameData, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { waitingRoomSlotLabel } from './waitingRoomSlotLabel';

function game(playerSlots: PlayerSlot[], matchMode: MatchMode): PendingGameData {
    return {
        status: 'PENDING',
        gameId: 'g',
        players: [],
        pendingConfiguration: { playerSlots, settings: { matchMode } }
    };
}

const slots: PlayerSlot[] = [
    { slotIndex: 0, type: 'Set', name: 'Host', teamId: 0 },
    { slotIndex: 1, type: 'AI', name: 'Bot', difficulty: 'easy', teamId: 1 },
    { slotIndex: 2, type: 'Open', teamId: 0 }
];

describe('waitingRoomSlotLabel', () => {
    it('shows team and AI difficulty in Teams mode', () => {
        const g = game(slots, 'teams');
        expect(waitingRoomSlotLabel(0, g)).toBe('Player 1 · Team A');
        expect(waitingRoomSlotLabel(1, g)).toBe('Player 2 · Team B · Easy AI');
        expect(waitingRoomSlotLabel(2, g)).toBe('Player 3 · Team A');
    });

    it('omits teams in free-for-all', () => {
        const g = game(slots, 'ffa');
        expect(waitingRoomSlotLabel(0, g)).toBe('Player 1');
        expect(waitingRoomSlotLabel(1, g)).toBe('Player 2 · Easy AI');
    });

    it('falls back to the plain label without configuration', () => {
        expect(waitingRoomSlotLabel(3, null)).toBe('Player 4');
    });
});
