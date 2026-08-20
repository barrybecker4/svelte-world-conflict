import { describe, expect, it } from 'vitest';
import { buildPlayersForStart, createPlayer } from './api-utils';
import type { GameRecord } from './storage/GameStorage';

function pendingRecord(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'wh-start',
        status: 'PENDING',
        players: [createPlayer('Host', 0, false)],
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' },
                { slotIndex: 2, type: 'AI', name: 'Viper', difficulty: 'hard' },
                { slotIndex: 3, type: 'Open' }
            ],
            settings: { tableSize: 4, scoreTo: 7, puckFriction: 'normal' }
        },
        ...overrides
    };
}

describe('buildPlayersForStart', () => {
    it('fills Open seats with easy AI and keeps configured AI difficulty', () => {
        const players = buildPlayersForStart(pendingRecord());
        expect(
            players.map(p => ({ slot: p.slotIndex, isAI: p.isAI, difficulty: p.difficulty }))
        ).toEqual([
            { slot: 0, isAI: false, difficulty: undefined },
            { slot: 1, isAI: true, difficulty: 'easy' },
            { slot: 2, isAI: true, difficulty: 'hard' },
            { slot: 3, isAI: true, difficulty: 'easy' }
        ]);
    });

    it('does not replace humans who already joined Open seats', () => {
        const record = pendingRecord({
            players: [createPlayer('Host', 0, false), createPlayer('Joiner', 1, false)]
        });
        const players = buildPlayersForStart(record);
        expect(players.filter(p => p.slotIndex === 1)).toHaveLength(1);
        expect(players.find(p => p.slotIndex === 1)).toMatchObject({
            isAI: false,
            name: 'Joiner'
        });
        expect(players.find(p => p.slotIndex === 3)?.difficulty).toBe('easy');
    });
});
