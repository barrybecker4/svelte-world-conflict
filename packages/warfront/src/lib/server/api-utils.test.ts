import { describe, expect, it } from 'vitest';
import { buildPlayersForStart, getHostSlotIndex, createPlayer } from './api-utils';
import { DEFAULT_AI_DIFFICULTY } from '#lib/game/constants/gameConstants.js';
import type { GameRecord } from './storage/GameStorage';

function pendingRecord(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'wf_test',
        status: 'PENDING',
        players: [createPlayer('Host', 0, false)],
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' },
                { slotIndex: 2, type: 'AI', name: 'Bot', difficulty: 'hard' }
            ],
            settings: { arenaId: 'frostRift', fogOfWar: true, gameSpeed: 1, unitCap: 100 }
        },
        ...overrides
    };
}

describe('buildPlayersForStart', () => {
    it('fills Open and AI slots not already occupied', () => {
        const players = buildPlayersForStart(pendingRecord());
        expect(players.map(p => ({ slot: p.slotIndex, ai: p.isAI }))).toEqual([
            { slot: 0, ai: false },
            { slot: 1, ai: true },
            { slot: 2, ai: true }
        ]);
        expect(players[1]!.difficulty).toBe(DEFAULT_AI_DIFFICULTY);
        expect(players[2]!.difficulty).toBe('hard');
    });

    it('does not duplicate occupied slots', () => {
        const record = pendingRecord({
            players: [createPlayer('Host', 0, false), createPlayer('Joiner', 1, false)]
        });
        const players = buildPlayersForStart(record);
        expect(players.filter(p => p.slotIndex === 1)).toHaveLength(1);
        expect(players.find(p => p.slotIndex === 1)!.isAI).toBe(false);
    });
});

describe('getHostSlotIndex', () => {
    it('returns lowest non-AI slot', () => {
        expect(
            getHostSlotIndex([
                createPlayer('Bot', 0, true),
                createPlayer('Host', 2, false),
                createPlayer('Joiner', 1, false)
            ])
        ).toBe(1);
    });

    it('returns null when no humans', () => {
        expect(getHostSlotIndex([createPlayer('Bot', 0, true)])).toBeNull();
    });
});
