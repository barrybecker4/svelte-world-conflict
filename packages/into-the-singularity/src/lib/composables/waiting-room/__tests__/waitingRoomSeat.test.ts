import { describe, it, expect } from 'vitest';
import { buildWaitingRoomJoinResult, preserveWaitingRoomPlayerId } from '../waitingRoomSeat';

const uuid = '3f2b8c1a-9d4e-4f6a-8b2c-1e5d7a9c0b3f';

function seatRecord(playerId: string, playerSlotIndex = 1) {
    return { playerId, playerSlotIndex, playerName: 'Strategizer', isCreator: false };
}

describe('buildWaitingRoomJoinResult', () => {
    it('reports success so the Waiting Room Shell seats the player', () => {
        expect(buildWaitingRoomJoinResult(1, 'Strategizer')).toEqual({
            success: true,
            player: { slotIndex: 1, name: 'Strategizer' }
        });
    });
});

describe('preserveWaitingRoomPlayerId', () => {
    it('keeps the UUID when the same seat is re-saved with its slot index as the id', () => {
        const result = preserveWaitingRoomPlayerId(seatRecord(uuid), seatRecord('1'));

        expect(result).toEqual(seatRecord(uuid));
    });

    it('keeps the UUID when the incoming id is any numeric string for the same seat', () => {
        expect(preserveWaitingRoomPlayerId(seatRecord(uuid), seatRecord('7')).playerId).toBe(uuid);
    });

    it('takes a new UUID for the same seat', () => {
        const nextUuid = 'a1b2c3d4-0000-4000-8000-123456789abc';

        expect(preserveWaitingRoomPlayerId(seatRecord(uuid), seatRecord(nextUuid)).playerId).toBe(nextUuid);
    });

    it('does not carry the UUID over to a different seat', () => {
        expect(preserveWaitingRoomPlayerId(seatRecord(uuid, 1), seatRecord('2', 2))).toEqual(seatRecord('2', 2));
    });

    it('uses the incoming record when nothing is stored', () => {
        expect(preserveWaitingRoomPlayerId(null, seatRecord('1'))).toEqual(seatRecord('1'));
    });

    it('uses the incoming id when the stored id is empty', () => {
        expect(preserveWaitingRoomPlayerId(seatRecord(''), seatRecord('1')).playerId).toBe('1');
    });
});
