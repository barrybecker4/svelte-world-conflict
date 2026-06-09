import { describe, expect, it } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import {
    createEmptyStats,
    getTodayDateKey,
    mergeStartedPlayerNames,
    seatedHumans,
    updatePlayerCounts
} from './gameStatsAggregation';

function gameWithPlayers(): GameRecord {
    return {
        gameId: 'dnd-stats',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 3,
        players: [
            { slotIndex: 0, name: 'Alice', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'Bob', color: '#0f0', isAI: false },
            { slotIndex: 2, name: 'DM Bot', color: '#00f', isAI: true }
        ],
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now(),
        lastUpdateAt: 1000
    };
}

describe('gameStatsAggregation', () => {
    it('createEmptyStats initializes counters', () => {
        const stats = createEmptyStats('2026-01-01');
        expect(stats.gamesStarted).toBe(0);
        expect(stats.uniquePlayerNames).toEqual([]);
    });

    it('getTodayDateKey returns ISO date', () => {
        expect(getTodayDateKey()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('seatedHumans excludes AI and empty names', () => {
        const humans = seatedHumans(gameWithPlayers());
        expect(humans.map((p) => p.name)).toEqual(['Alice', 'Bob']);
    });

    it('updatePlayerCounts tallies humans and multi-human games', () => {
        const stats = createEmptyStats('2026-01-01');
        updatePlayerCounts(stats, gameWithPlayers());
        expect(stats.totalHumanPlayers).toBe(2);
        expect(stats.totalAiPlayers).toBe(1);
        expect(stats.gamesWithMultipleHumans).toBe(1);
        expect(stats.uniquePlayerNames).toEqual(['Alice', 'Bob']);
    });

    it('mergeStartedPlayerNames deduplicates lobby names', () => {
        const stats = createEmptyStats('2026-01-01');
        stats.startedPlayerNames = ['Alice'];
        mergeStartedPlayerNames(stats, gameWithPlayers());
        expect(stats.startedPlayerNames).toEqual(['Alice', 'Bob']);
    });
});
