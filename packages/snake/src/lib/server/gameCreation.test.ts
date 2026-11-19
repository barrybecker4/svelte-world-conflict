import { describe, expect, it } from 'vitest';
import { createGameRecord, createDefaultSlots, determineGameAttributes } from './gameCreation';
import { ApiError, createPlayer } from '#lib/server/api/index.js';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player, PlayerSlot } from '#lib/game/entities/gameTypes.js';

describe('determineGameAttributes', () => {
    it('creates a pending lobby when slots are empty', () => {
        const players: Player[] = [];
        const result = determineGameAttributes('MULTIPLAYER', [], 'Alpha', players);
        expect(result).toEqual({ gameStatus: 'PENDING', finalGameType: 'MULTIPLAYER', playMode: 'room' });
        expect(players).toHaveLength(1);
        expect(players[0]!.slotIndex).toBe(0);
    });

    it('rejects AI-only configurations', () => {
        const players: Player[] = [];
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'AI', name: 'Bot', difficulty: 'easy' },
            { slotIndex: 1, type: 'AI', name: 'Bot2', difficulty: 'medium' }
        ];
        expect(() => determineGameAttributes('MULTIPLAYER', slots, 'Creator', players)).toThrow(ApiError);
        expect(() => determineGameAttributes('MULTIPLAYER', slots, 'Creator', players)).toThrow(
            /At least one human player/
        );
    });

    it('rejects too many active slots', () => {
        const players: Player[] = [];
        const slots: PlayerSlot[] = Array.from({ length: SNAKE_CONSTANTS.MAX_PLAYERS + 1 }, (_, i) => ({
            slotIndex: i,
            type: i === 0 ? ('Set' as const) : ('Open' as const),
            name: i === 0 ? 'Host' : undefined
        }));
        expect(() => determineGameAttributes('MULTIPLAYER', slots, 'Creator', players)).toThrow(/At most/);
    });

    it('keeps PENDING when Open slots remain', () => {
        const players: Player[] = [];
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'Host' },
            { slotIndex: 1, type: 'Open' }
        ];
        const result = determineGameAttributes('MULTIPLAYER', slots, 'Host', players);
        expect(result.gameStatus).toBe('PENDING');
        expect(players).toHaveLength(1);
    });

    it('instant-starts when no open slots', () => {
        const players: Player[] = [];
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'Host' },
            { slotIndex: 1, type: 'AI', name: 'Bot', difficulty: 'medium' }
        ];
        const result = determineGameAttributes('MULTIPLAYER', slots, 'Host', players);
        expect(result.gameStatus).toBe('ACTIVE');
        expect(result.playMode).toBe('local');
        expect(players).toHaveLength(2);
    });
});

describe('createGameRecord', () => {
    it('builds a pending lobby for the creator', () => {
        const record = createGameRecord({ playerName: 'Alpha' });
        expect(record.status).toBe('PENDING');
        expect(record.players).toHaveLength(1);
        expect(record.pendingConfiguration?.playerSlots).toEqual([
            expect.objectContaining({ slotIndex: 0, type: 'Set', name: 'Alpha' })
        ]);
    });

    it('rejects duplicate names', () => {
        expect(() =>
            createGameRecord({
                playerName: 'Alpha',
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Alpha' },
                    { slotIndex: 1, type: 'Set', name: 'Alpha' }
                ]
            })
        ).toThrow(ApiError);
    });

    it('creates ACTIVE local game for human + AI', () => {
        const record = createGameRecord({
            playerName: 'Host',
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'AI', difficulty: 'easy' }
            ]
        });
        expect(record.status).toBe('ACTIVE');
        expect(record.playMode).toBe('local');
        expect(record.gameState).toBeTruthy();
        expect(record.pendingConfiguration).toBeUndefined();
    });
});

describe('createDefaultSlots', () => {
    it('maps players to Set/AI slots', () => {
        const players = [createPlayer('A', 0, false), createPlayer('B', 1, true, 'hard')];
        expect(createDefaultSlots(players)).toEqual([
            { slotIndex: 0, type: 'Set', name: 'A', difficulty: undefined },
            { slotIndex: 1, type: 'AI', name: 'B', difficulty: 'hard' }
        ]);
    });
});
