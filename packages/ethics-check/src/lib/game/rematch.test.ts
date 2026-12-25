import { describe, expect, it } from 'vitest';
import { PLAYER_COLORS } from './constants';
import { createRematchRecord } from './rematch';
import { createPendingEthicsState } from './startFromLobby';
import type { GameRecord } from './types';

function completedWithEmptySeat(): GameRecord {
    return {
        gameId: 'source',
        status: 'COMPLETED',
        hostSlotIndex: 1,
        maxPlayers: 3,
        players: [
            { slotIndex: 0, name: 'Alice', color: PLAYER_COLORS[0]!, isAI: false },
            { slotIndex: 1, name: 'Bob', color: PLAYER_COLORS[1]!, isAI: false },
            { slotIndex: 2, name: '', color: PLAYER_COLORS[2]!, isAI: false }
        ],
        ethicsState: {
            ...createPendingEthicsState(),
            phase: 'GAME_OVER',
            endedByLeave: false,
            winnerSlot: 0
        },
        createdAt: 1,
        lastMoveAt: 1,
        lastUpdateAt: 1
    };
}

describe('createRematchRecord after a mid-game leave', () => {
    it('compacts empty seats and keeps only named humans', () => {
        const rematch = createRematchRecord(completedWithEmptySeat(), 'rematch-1', 2_000);
        expect(rematch.players).toHaveLength(2);
        expect(rematch.players.map(p => p.name)).toEqual(['Alice', 'Bob']);
        expect(rematch.players.map(p => p.slotIndex)).toEqual([0, 1]);
        expect(rematch.maxPlayers).toBe(2);
        expect(rematch.hostSlotIndex).toBe(1);
        expect(rematch.status).toBe('PENDING');
    });
});
