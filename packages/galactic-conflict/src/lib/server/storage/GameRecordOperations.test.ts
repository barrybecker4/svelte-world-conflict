import { describe, expect, it } from 'vitest';
import { canGameStart } from './GameRecordOperations';
import type { GameRecord } from './GameStorage';

function pendingGame(slotTypes: Array<'Set' | 'Open' | 'AI' | 'Disabled' | 'Off'>): GameRecord {
    return {
        gameId: 'gc-test',
        status: 'PENDING',
        players: slotTypes.flatMap((type, slotIndex) =>
            type === 'Set' || type === 'AI'
                ? [{ slotIndex, name: type === 'AI' ? 'AI' : `P${slotIndex}`, color: '#fff', isAI: type === 'AI' }]
                : []
        ),
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: slotTypes.map((type, slotIndex) => ({ slotIndex, type }))
        }
    };
}

describe('canGameStart', () => {
    it('starts when every active seat is filled and unused seats are Off', () => {
        expect(canGameStart(pendingGame(['Set', 'Set', 'Off', 'Off']))).toBe(true);
    });

    it('waits while an Open seat remains', () => {
        expect(canGameStart(pendingGame(['Set', 'Open', 'Off', 'Off']))).toBe(false);
    });
});
