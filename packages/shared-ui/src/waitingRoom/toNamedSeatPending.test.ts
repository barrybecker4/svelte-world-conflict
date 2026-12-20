import { describe, expect, it } from 'vitest';
import { toNamedSeatPending } from './toNamedSeatPending';

describe('toNamedSeatPending', () => {
    it('marks empty names as open seats and keeps filled players', () => {
        const pending = toNamedSeatPending({
            status: 'PENDING',
            hostSlotIndex: 0,
            roomCode: 'ABCD',
            players: [
                { slotIndex: 0, name: 'Kim' },
                { slotIndex: 1, name: '' },
                { slotIndex: 2, name: 'Bot', isAI: true }
            ]
        });

        expect(pending.players).toEqual([
            { slotIndex: 0, name: 'Kim', isAI: undefined },
            { slotIndex: 2, name: 'Bot', isAI: true }
        ]);
        expect(pending.pendingConfiguration?.playerSlots).toEqual([
            { slotIndex: 0, type: 'Set', name: 'Kim' },
            { slotIndex: 1, type: 'Open' },
            { slotIndex: 2, type: 'AI', name: 'Bot' }
        ]);
        expect(pending.roomCode).toBe('ABCD');
    });
});
