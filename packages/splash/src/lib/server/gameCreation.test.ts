import { describe, it, expect } from 'vitest';
import { createGameRecord, determineGameAttributes } from './gameCreation';

describe('createGameRecord', () => {
    it('creates PENDING multiplayer with Open seats', () => {
        const record = createGameRecord({
            playerName: 'Host',
            gameType: 'MULTIPLAYER',
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' }
            ]
        });
        expect(record.status).toBe('PENDING');
        expect(record.playMode).toBeUndefined();
        expect(record.pendingConfiguration?.playerSlots.some(s => s.type === 'Open')).toBe(true);
    });

    it('creates ACTIVE solo+AI as playMode local', () => {
        const record = createGameRecord({
            playerName: 'Host',
            gameType: 'MULTIPLAYER',
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'AI', difficulty: 'medium' }
            ]
        });
        expect(record.status).toBe('ACTIVE');
        expect(record.playMode).toBe('local');
        expect(record.gameState?.gameId).toBe(record.gameId);
    });

    it('creates ACTIVE two-human as playMode room', () => {
        const record = createGameRecord({
            playerName: 'Host',
            gameType: 'MULTIPLAYER',
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Set', name: 'Guest' }
            ]
        });
        expect(record.status).toBe('ACTIVE');
        expect(record.playMode).toBe('room');
    });

    it('throws on duplicate player names', () => {
        expect(() =>
            createGameRecord({
                playerName: 'Same',
                gameType: 'MULTIPLAYER',
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Same' },
                    { slotIndex: 1, type: 'Set', name: 'Same' }
                ]
            })
        ).toThrow(/Duplicate player name/);
    });

    it('throws when fewer than minimum players', () => {
        expect(() =>
            createGameRecord({
                playerName: 'Host',
                gameType: 'MULTIPLAYER',
                playerSlots: [{ slotIndex: 0, type: 'Set', name: 'Host' }]
            })
        ).toThrow(/At least 2 players are required/);
    });
});

describe('determineGameAttributes', () => {
    it('PENDING lobby with empty slots', () => {
        const players: Parameters<typeof determineGameAttributes>[3] = [];
        const attrs = determineGameAttributes('MULTIPLAYER', [], 'Host', players);
        expect(attrs.gameStatus).toBe('PENDING');
        expect(players).toHaveLength(1);
    });
});
