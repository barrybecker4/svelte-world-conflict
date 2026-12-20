import { describe, expect, it } from 'vitest';
import { createInitialState } from './logic';
import { movePlayerToEmptySeat } from './seatMove';
import type { GameRecord } from './types';

function lobby(): GameRecord {
    return {
        gameId: 'qd-seat',
        status: 'PENDING',
        hostSlotIndex: 0,
        players: [
            { slotIndex: 0, name: 'Host', color: '#0d9488', isAI: false },
            { slotIndex: 1, name: '', color: '#2563eb', isAI: false },
            { slotIndex: 2, name: 'Joiner', color: '#d97706', isAI: false }
        ],
        qDayState: createInitialState('qd-seat', 1),
        createdAt: 1,
        lastMoveAt: 1,
        lastUpdateAt: 1,
        currentPlayerSlot: 0
    };
}

describe('movePlayerToEmptySeat', () => {
    it('moves a seated player onto an empty role seat', () => {
        const game = lobby();
        const result = movePlayerToEmptySeat(game, 2, 1);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.player.slotIndex).toBe(1);
        expect(result.player.name).toBe('Joiner');
        expect(game.players.find(p => p.slotIndex === 1)?.name).toBe('Joiner');
        expect(game.players.find(p => p.slotIndex === 2)?.name).toBe('');
    });

    it('updates hostSlotIndex when the host moves', () => {
        const game = lobby();
        game.rematchArrivedSlots = [0, 2];
        game.players[0].role = 'A';
        game.players[1].role = 'B';
        const result = movePlayerToEmptySeat(game, 0, 1);
        expect(result.ok).toBe(true);
        expect(game.hostSlotIndex).toBe(1);
        expect(game.rematchArrivedSlots).toEqual([1, 2]);
        expect(game.players[0].role).toBe('A');
        expect(game.players[1].role).toBe('B');
        expect(game.players.find(p => p.slotIndex === 1)?.name).toBe('Host');
    });

    it('rejects moves onto occupied seats', () => {
        const game = lobby();
        const result = movePlayerToEmptySeat(game, 0, 2);
        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.error).toMatch(/taken/i);
    });
});
