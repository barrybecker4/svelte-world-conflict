import { describe, expect, it } from 'vitest';
import { createPendingEthicsState } from '#lib/game/startFromLobby.js';
import type { GameRecord } from '#lib/game/types.js';
import { gameRecordToLobbySummary } from './lobbySummary';

function game(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    return {
        gameId: 'echeck-sum',
        roomCode: 'ROOM',
        hostSlotIndex: 0,
        status: 'PENDING',
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'Host', color: '#dc2626', isAI: false },
            { slotIndex: 1, name: '', color: '#2563eb', isAI: false },
            { slotIndex: 2, name: '', color: '#fff', isAI: false },
            { slotIndex: 3, name: '', color: '#0f0', isAI: false }
        ],
        ethicsState: createPendingEthicsState('teen', []),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        ...overrides
    };
}

describe('gameRecordToLobbySummary', () => {
    it('counts named seats and preserves host/room fields', () => {
        expect(gameRecordToLobbySummary(game())).toMatchObject({
            gameId: 'echeck-sum',
            roomCode: 'ROOM',
            hostSlotIndex: 0,
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 4,
            createdAt: 1000
        });
    });

    it('ignores blank seat names when counting players', () => {
        const summary = gameRecordToLobbySummary(
            game({
                players: [
                    { slotIndex: 0, name: 'A', color: '#dc2626', isAI: false },
                    { slotIndex: 1, name: '  ', color: '#2563eb', isAI: false }
                ],
                maxPlayers: 2
            })
        );
        expect(summary.playerCount).toBe(1);
    });
});
