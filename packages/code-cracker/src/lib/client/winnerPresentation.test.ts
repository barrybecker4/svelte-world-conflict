import { describe, expect, it } from 'vitest';
import { nextFocusedSlot, winnerSeatIndex } from './winnerPresentation.js';

describe('winnerSeatIndex', () => {
    it('returns winner when completed with a winner', () => {
        expect(
            winnerSeatIndex({ status: 'COMPLETED', winnerSlotIndex: 2, noWinner: false })
        ).toBe(2);
    });

    it('returns null when noWinner or not completed', () => {
        expect(
            winnerSeatIndex({ status: 'COMPLETED', winnerSlotIndex: null, noWinner: true })
        ).toBeNull();
        expect(
            winnerSeatIndex({ status: 'ACTIVE', winnerSlotIndex: 2, noWinner: false })
        ).toBeNull();
    });
});

describe('nextFocusedSlot', () => {
    const boards = [
        { slotIndex: 1, status: 'active' },
        { slotIndex: 2, status: 'solved' }
    ];

    it('focuses winner on transition into completed', () => {
        expect(
            nextFocusedSlot({
                previousStatus: 'ACTIVE',
                status: 'COMPLETED',
                winnerSlotIndex: 2,
                noWinner: false,
                focusedSlot: 1,
                boards
            })
        ).toBe(2);
    });

    it('focuses winner on first load of completed game', () => {
        expect(
            nextFocusedSlot({
                previousStatus: null,
                status: 'COMPLETED',
                winnerSlotIndex: 2,
                noWinner: false,
                focusedSlot: null,
                boards
            })
        ).toBe(2);
    });

    it('does not re-force winner on later completed refresh', () => {
        expect(
            nextFocusedSlot({
                previousStatus: 'COMPLETED',
                status: 'COMPLETED',
                winnerSlotIndex: 2,
                noWinner: false,
                focusedSlot: 1,
                boards
            })
        ).toBe(1);
    });

    it('uses pending then first board when focused is null during play', () => {
        expect(
            nextFocusedSlot({
                previousStatus: 'ACTIVE',
                status: 'ACTIVE',
                winnerSlotIndex: null,
                noWinner: false,
                focusedSlot: null,
                boards: [
                    { slotIndex: 1, status: 'active' },
                    { slotIndex: 2, status: 'waiting_score' }
                ]
            })
        ).toBe(2);
    });
});
