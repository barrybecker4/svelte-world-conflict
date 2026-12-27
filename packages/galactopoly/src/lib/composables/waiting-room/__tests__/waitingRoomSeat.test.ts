import { describe, it, expect } from 'vitest';
import { buildWaitingRoomJoinResult } from '../waitingRoomSeat';

describe('buildWaitingRoomJoinResult', () => {
    it('reports success so the Waiting Room Shell seats the player', () => {
        expect(buildWaitingRoomJoinResult(1, 'Minion')).toEqual({
            success: true,
            player: { slotIndex: 1, name: 'Minion' }
        });
    });

    it('passes gameStarted so the final joiner enters the auto-started game', () => {
        expect(buildWaitingRoomJoinResult(3, 'Strategizer', true)).toEqual({
            success: true,
            player: { slotIndex: 3, name: 'Strategizer' },
            gameStarted: true
        });
    });

    it('omits gameStarted when the room is still waiting', () => {
        expect(buildWaitingRoomJoinResult(2, 'Researcher', false)).toEqual({
            success: true,
            player: { slotIndex: 2, name: 'Researcher' }
        });
    });
});
