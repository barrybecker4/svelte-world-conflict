import { describe, expect, it } from 'vitest';
import {
    findJoinSlotForPlayer,
    findFirstEmptyNamedSeat,
    findFirstOpenConfiguredSlot,
    findFirstUnclaimedStudentSlot,
    getHostSlotIndex,
    isCurrentPlayerForSlot
} from './seats';

describe('findFirstEmptyNamedSeat', () => {
    it('returns first seat without a name', () => {
        expect(
            findFirstEmptyNamedSeat([
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: '' },
                { slotIndex: 2, name: 'Bob' }
            ])
        ).toBe(1);
    });

    it('returns -1 when full', () => {
        expect(
            findFirstEmptyNamedSeat([
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Bob' }
            ])
        ).toBe(-1);
    });
});

describe('findFirstOpenConfiguredSlot', () => {
    it('returns lowest open slot not yet taken', () => {
        expect(
            findFirstOpenConfiguredSlot(
                {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' },
                        { slotIndex: 1, type: 'Open' },
                        { slotIndex: 2, type: 'Open' }
                    ]
                },
                [{ slotIndex: 0, name: 'Host' }]
            )
        ).toBe(1);
    });

    it('skips taken open slots', () => {
        expect(
            findFirstOpenConfiguredSlot(
                {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' },
                        { slotIndex: 1, type: 'Open' },
                        { slotIndex: 2, type: 'Open' }
                    ]
                },
                [{ slotIndex: 0 }, { slotIndex: 1 }]
            )
        ).toBe(2);
    });
});

describe('findFirstUnclaimedStudentSlot', () => {
    it('returns first unclaimed student slot', () => {
        expect(
            findFirstUnclaimedStudentSlot({
                players: [{ slotIndex: 0 }, { slotIndex: 1 }],
                playerRoles: { '0': 'student', '1': 'student' },
                slotClaims: { '0': 'claim-0' }
            })
        ).toBe(1);
    });
});

describe('isCurrentPlayerForSlot', () => {
    it('matches by player name when slot index differs', () => {
        expect(
            isCurrentPlayerForSlot({
                slotIndex: 1,
                slotPlayerName: 'Alice',
                currentPlayerName: 'Alice',
                currentPlayerId: 2
            })
        ).toBe(true);
    });

    it('falls back to slot index when names are missing', () => {
        expect(
            isCurrentPlayerForSlot({
                slotIndex: 1,
                slotPlayerName: 'Bob',
                currentPlayerId: 1
            })
        ).toBe(true);
    });
});

describe('getHostSlotIndex', () => {
    it('returns lowest non-AI slot', () => {
        expect(
            getHostSlotIndex([
                { slotIndex: 0, isAI: true },
                { slotIndex: 2, isAI: false },
                { slotIndex: 1, isAI: false }
            ])
        ).toBe(1);
    });

    it('returns null when no humans', () => {
        expect(getHostSlotIndex([{ slotIndex: 0, isAI: true }])).toBeNull();
    });
});

describe('findJoinSlotForPlayer', () => {
    const config = {
        playerSlots: [
            { slotIndex: 0, type: 'Open', reservedFor: 'Alice' },
            { slotIndex: 1, type: 'Set' },
            { slotIndex: 2, type: 'Open', reservedFor: 'Carol' }
        ]
    };

    it('gives a returning rematch player the seat reserved for their name', () => {
        expect(findJoinSlotForPlayer(config, [{ slotIndex: 1 }], 'carol ')).toBe(2);
    });

    it('falls back to the first open seat for anyone else', () => {
        expect(findJoinSlotForPlayer(config, [{ slotIndex: 1 }], 'Dave')).toBe(0);
    });

    it('ignores a reserved seat that is already taken', () => {
        expect(findJoinSlotForPlayer(config, [{ slotIndex: 1 }, { slotIndex: 2 }], 'Carol')).toBe(0);
    });
});
