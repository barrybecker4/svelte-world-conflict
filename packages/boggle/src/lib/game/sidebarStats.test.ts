import { describe, expect, it } from 'vitest';
import { buildSidebarPlayerRows, shouldRankByPoints } from './sidebarStats.js';
import type { GameRecord, Player } from './types.js';
import { createInitialBoggleState } from './redact.js';

function makeGame(overrides: Partial<GameRecord['boggle']> = {}): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [],
        boggle: {
            ...createInitialBoggleState(60_000, 4),
            ...overrides
        },
        createdAt: 0,
        lastUpdateAt: 0
    };
}

const players: Player[] = [
    { slotIndex: 0, name: 'Researcher', color: '#f00' },
    { slotIndex: 1, name: 'Chief', color: '#0f0' }
];

describe('sidebarStats', () => {
    it('ranks by points once results exist', () => {
        const game = makeGame({
            phase: 'RESULTS',
            scores: { '0': 1, '1': 5 },
            wordsBySlot: { '0': ['A', 'B', 'C', 'D', 'E', 'F', 'G'], '1': ['H', 'I', 'J', 'K', 'L'] },
            breakdown: { bySlot: {}, duplicateWords: [] }
        });
        expect(shouldRankByPoints(game, true)).toBe(true);
        const rows = buildSidebarPlayerRows(game, players, true);
        expect(rows.map(r => r.name)).toEqual(['Chief', 'Researcher']);
        expect(rows[0]?.meta).toBe(': 5 pts');
        expect(rows[1]?.meta).toBe(': 1 pt');
    });

    it('shows singular word during play and keeps seat order', () => {
        const game = makeGame({
            phase: 'PLAYING',
            wordsBySlot: { '0': ['CAT'], '1': ['DOG', 'RAT'] }
        });
        expect(shouldRankByPoints(game, false)).toBe(false);
        const rows = buildSidebarPlayerRows(game, players, false);
        expect(rows.map(r => r.name)).toEqual(['Researcher', 'Chief']);
        expect(rows[0]?.meta).toBe(': 1 word');
        expect(rows[1]?.meta).toBe(': 2 words');
    });

    it('reads redacted word counts during play', () => {
        const game = makeGame({
            phase: 'PLAYING',
            wordsBySlot: {
                '0': ['CAT'],
                '1': { wordCount: 4 } as unknown as string[]
            }
        });
        const rows = buildSidebarPlayerRows(game, players, false);
        expect(rows[1]?.meta).toBe(': 4 words');
    });
});
