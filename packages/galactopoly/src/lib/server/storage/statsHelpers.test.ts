import { describe, it, expect } from 'vitest';
import {
    serializeMinDuration,
    deserializeMinDuration,
    normalizeStats,
    prepareStatsForStorage
} from './statsHelpers';
import type { DailyGameStats } from './types';

function createMinimalStats(overrides: Partial<DailyGameStats> = {}): DailyGameStats {
    return {
        date: '2025-01-27',
        completedGames: 0,
        incompleteGames: 0,
        gamesStarted: 0,
        gamesWithMultipleHumans: 0,
        totalHumanPlayers: 0,
        totalAiPlayers: 0,
        uniquePlayerNames: [],
        totalDurationMinutes: 0,
        minDurationMinutes: Infinity,
        maxDurationMinutes: 0,
        endReasons: { elimination: 0, timeLimit: 0, resignation: 0 },
        winners: { human: 0, ai: 0, drawn: 0 },
        errors: [],
        ...overrides
    };
}

describe('statsHelpers', () => {
    describe('serializeMinDuration', () => {
        it('converts Infinity to null', () => {
            expect(serializeMinDuration(Infinity)).toBe(null);
        });

        it('returns finite numbers unchanged', () => {
            expect(serializeMinDuration(0)).toBe(0);
            expect(serializeMinDuration(5.5)).toBe(5.5);
            expect(serializeMinDuration(120)).toBe(120);
        });
    });

    describe('deserializeMinDuration', () => {
        it('converts null to Infinity', () => {
            expect(deserializeMinDuration(null)).toBe(Infinity);
        });

        it('converts undefined to Infinity', () => {
            expect(deserializeMinDuration(undefined)).toBe(Infinity);
        });

        it('returns numbers unchanged', () => {
            expect(deserializeMinDuration(0)).toBe(0);
            expect(deserializeMinDuration(10)).toBe(10);
        });
    });

    describe('normalizeStats', () => {
        it('passes through other fields and deserializes minDurationMinutes', () => {
            const stats = createMinimalStats({
                date: '2025-01-26',
                completedGames: 3,
                minDurationMinutes: null as unknown as number
            });
            const result = normalizeStats(stats);
            expect(result.date).toBe('2025-01-26');
            expect(result.completedGames).toBe(3);
            expect(result.minDurationMinutes).toBe(Infinity);
        });

        it('leaves finite minDurationMinutes unchanged', () => {
            const stats = createMinimalStats({ minDurationMinutes: 15 });
            const result = normalizeStats(stats);
            expect(result.minDurationMinutes).toBe(15);
        });
    });

    describe('prepareStatsForStorage', () => {
        it('passes through other fields and serializes minDurationMinutes', () => {
            const stats = createMinimalStats({
                date: '2025-01-25',
                minDurationMinutes: Infinity
            });
            const result = prepareStatsForStorage(stats);
            expect(result.date).toBe('2025-01-25');
            expect(result.minDurationMinutes).toBe(null);
        });

        it('leaves finite minDurationMinutes unchanged', () => {
            const stats = createMinimalStats({ minDurationMinutes: 20 });
            const result = prepareStatsForStorage(stats);
            expect(result.minDurationMinutes).toBe(20);
        });
    });
});
