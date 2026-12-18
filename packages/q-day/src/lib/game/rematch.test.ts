import { describe, expect, it } from 'vitest';
import { createInitialState } from './logic';
import { createRematchRecord } from './rematch';
import type { GameRecord } from './types';

function completedGame(): GameRecord {
    return {
        gameId: 'qd-old',
        status: 'COMPLETED',
        hostSlotIndex: 0,
        players: [
            { slotIndex: 0, name: 'Host', color: '#0d9488', isAI: false },
            { slotIndex: 1, name: 'AI-1', color: '#2563eb', isAI: true }
        ],
        qDayState: createInitialState('qd-old', 100, undefined, { difficulty: 'standard' }),
        createdAt: 1,
        lastMoveAt: 1,
        lastUpdateAt: 1,
        currentPlayerSlot: 0
    };
}

describe('createRematchRecord', () => {
    it('copies difficulty and clock settings from the finished game', () => {
        const rematch = createRematchRecord(completedGame(), 'qd-new', 50, 0);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.qDayState.difficulty).toBe('standard');
        expect(rematch.qDayState.migrationsPerEpoch).toBe(1);
        expect(rematch.qDayState.qDayThreshold).toBe(6);
        expect(rematch.qDayState.maxEpochs).toBe(8);
    });

    it('makes the initiator host and leaves other humans free to return', () => {
        const source = completedGame();
        source.players[1] = { slotIndex: 1, name: 'Pat', color: '#2563eb', isAI: false };
        const rematch = createRematchRecord(source, 'qd-new', 50, 1);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.hostSlotIndex).toBe(1);
        expect(rematch.players.map(player => player.name)).toEqual(['', 'Pat']);
        expect(rematch.rematchArrivedSlots).toEqual([1]);
    });
});
