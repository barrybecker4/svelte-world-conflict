import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/logic.js';
import type { GameRecord } from '#lib/game/types.js';
import { gameRecordToLobbySummary } from './lobbySummary';

function game(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    return {
        gameId: 'ttt-sum',
        roomCode: 'ROOM',
        hostSlotIndex: 0,
        status: 'PENDING',
        players: [
            { slotIndex: 0, name: 'Host', color: '#dc2626', isAI: false },
            { slotIndex: 1, name: '', color: '#2563eb', isAI: false }
        ],
        tttState: createInitialState('ttt-sum'),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        ...overrides
    };
}

describe('gameRecordToLobbySummary', () => {
    it('counts named seats and preserves host/room fields', () => {
        expect(gameRecordToLobbySummary(game())).toMatchObject({
            gameId: 'ttt-sum',
            roomCode: 'ROOM',
            hostSlotIndex: 0,
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 2,
            createdAt: 1000
        });
    });

    it('ignores blank seat names when counting players', () => {
        const summary = gameRecordToLobbySummary(
            game({
                players: [
                    { slotIndex: 0, name: 'A', color: '#dc2626', isAI: false },
                    { slotIndex: 1, name: '  ', color: '#2563eb', isAI: false }
                ]
            })
        );
        expect(summary.playerCount).toBe(1);
    });
});
