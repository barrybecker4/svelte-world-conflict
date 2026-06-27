import { describe, it, expect } from 'vitest';
import {
    determineEndReason,
    updatePlayerCounts,
    updateDurationStats,
    updateEndReason,
    updateWinnerStats
} from './statsAggregation';
import type { DailyGameStats, GameRecord } from './types';

function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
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
        errors: []
    };
}

function createMinimalGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = Date.now();
    return {
        gameId: 'game-1',
        status: 'COMPLETED',
        players: [
            { slotIndex: 0, name: 'Alice', isAI: false } as any,
            { slotIndex: 1, name: 'AI Bot', isAI: true } as any
        ],
        gameState: undefined,
        createdAt: now - 10 * 60 * 1000,
        lastUpdateAt: now,
        gameType: 'MULTIPLAYER',
        ...overrides
    };
}

describe('statsAggregation', () => {
    describe('determineEndReason', () => {
        it('returns null when gameState is missing', () => {
            const game = createMinimalGame({ gameState: undefined });
            expect(determineEndReason(game)).toBeNull();
        });

        it('returns RESIGNATION when endResult is player and duration < 5 min', () => {
            const base = Date.now();
            const game = createMinimalGame({
                gameState: { endResult: { isAI: false } } as any,
                createdAt: base - 2 * 60 * 1000,
                lastUpdateAt: base
            });
            expect(determineEndReason(game)).toBe('RESIGNATION');
        });

        it('returns ELIMINATION when endResult is player and duration >= 5 min', () => {
            const base = Date.now();
            const game = createMinimalGame({
                gameState: { endResult: { isAI: true } } as any,
                createdAt: base - 10 * 60 * 1000,
                lastUpdateAt: base
            });
            expect(determineEndReason(game)).toBe('ELIMINATION');
        });

        it('returns TIME_LIMIT when endResult is DRAWN_GAME', () => {
            const game = createMinimalGame({
                gameState: { endResult: 'DRAWN_GAME' } as any
            });
            expect(determineEndReason(game)).toBe('TIME_LIMIT');
        });

        it('returns ELIMINATION as default when endResult is falsy', () => {
            const game = createMinimalGame({
                gameState: {} as any
            });
            expect(determineEndReason(game)).toBe('ELIMINATION');
        });
    });

    describe('updatePlayerCounts', () => {
        it('increments totalHumanPlayers and totalAiPlayers', () => {
            const stats = createEmptyStats('2025-01-27');
            const game = createMinimalGame();
            updatePlayerCounts(stats, game);
            expect(stats.totalHumanPlayers).toBe(1);
            expect(stats.totalAiPlayers).toBe(1);
        });

        it('increments gamesWithMultipleHumans when >= 2 human players', () => {
            const stats = createEmptyStats('2025-01-27');
            const game = createMinimalGame({
                players: [
                    { slotIndex: 0, name: 'Alice', isAI: false } as any,
                    { slotIndex: 1, name: 'Bob', isAI: false } as any
                ]
            });
            updatePlayerCounts(stats, game);
            expect(stats.gamesWithMultipleHumans).toBe(1);
            expect(stats.totalHumanPlayers).toBe(2);
        });

        it('does not increment gamesWithMultipleHumans for single human', () => {
            const stats = createEmptyStats('2025-01-27');
            const game = createMinimalGame({
                players: [{ slotIndex: 0, name: 'Alice', isAI: false } as any]
            });
            updatePlayerCounts(stats, game);
            expect(stats.gamesWithMultipleHumans).toBe(0);
        });

        it('deduplicates uniquePlayerNames', () => {
            const stats = createEmptyStats('2025-01-27');
            stats.uniquePlayerNames = ['Alice'];
            const game = createMinimalGame({
                players: [{ slotIndex: 0, name: 'Alice', isAI: false } as any]
            });
            updatePlayerCounts(stats, game);
            expect(stats.uniquePlayerNames).toEqual(['Alice']);
        });

        it('appends new names to uniquePlayerNames', () => {
            const stats = createEmptyStats('2025-01-27');
            stats.uniquePlayerNames = ['Alice'];
            const game = createMinimalGame({
                players: [
                    { slotIndex: 0, name: 'Alice', isAI: false } as any,
                    { slotIndex: 1, name: 'Bob', isAI: false } as any
                ]
            });
            updatePlayerCounts(stats, game);
            expect(stats.uniquePlayerNames.sort()).toEqual(['Alice', 'Bob']);
        });
    });

    describe('updateDurationStats', () => {
        it('updates total, min, and max duration', () => {
            const stats = createEmptyStats('2025-01-27');
            updateDurationStats(stats, 10);
            expect(stats.totalDurationMinutes).toBe(10);
            expect(stats.minDurationMinutes).toBe(10);
            expect(stats.maxDurationMinutes).toBe(10);
        });

        it('updates min when new duration is smaller', () => {
            const stats = createEmptyStats('2025-01-27');
            stats.minDurationMinutes = 20;
            stats.maxDurationMinutes = 20;
            stats.totalDurationMinutes = 20;
            updateDurationStats(stats, 5);
            expect(stats.minDurationMinutes).toBe(5);
            expect(stats.maxDurationMinutes).toBe(20);
        });

        it('updates max when new duration is larger', () => {
            const stats = createEmptyStats('2025-01-27');
            stats.minDurationMinutes = 5;
            stats.maxDurationMinutes = 5;
            stats.totalDurationMinutes = 5;
            updateDurationStats(stats, 30);
            expect(stats.minDurationMinutes).toBe(5);
            expect(stats.maxDurationMinutes).toBe(30);
        });
    });

    describe('updateEndReason', () => {
        it('increments elimination when reason is ELIMINATION', () => {
            const stats = createEmptyStats('2025-01-27');
            updateEndReason(stats, 'ELIMINATION');
            expect(stats.endReasons.elimination).toBe(1);
        });

        it('increments timeLimit when reason is TIME_LIMIT', () => {
            const stats = createEmptyStats('2025-01-27');
            updateEndReason(stats, 'TIME_LIMIT');
            expect(stats.endReasons.timeLimit).toBe(1);
        });

        it('increments resignation when reason is RESIGNATION', () => {
            const stats = createEmptyStats('2025-01-27');
            updateEndReason(stats, 'RESIGNATION');
            expect(stats.endReasons.resignation).toBe(1);
        });

        it('does nothing when reason is null', () => {
            const stats = createEmptyStats('2025-01-27');
            updateEndReason(stats, null);
            expect(stats.endReasons.elimination).toBe(0);
            expect(stats.endReasons.timeLimit).toBe(0);
            expect(stats.endReasons.resignation).toBe(0);
        });
    });

    describe('updateWinnerStats', () => {
        it('increments winners.human when endResult is human player', () => {
            const stats = createEmptyStats('2025-01-27');
            updateWinnerStats(stats, { isAI: false });
            expect(stats.winners.human).toBe(1);
        });

        it('increments winners.ai when endResult is AI player', () => {
            const stats = createEmptyStats('2025-01-27');
            updateWinnerStats(stats, { isAI: true });
            expect(stats.winners.ai).toBe(1);
        });

        it('increments winners.drawn when endResult is DRAWN_GAME', () => {
            const stats = createEmptyStats('2025-01-27');
            updateWinnerStats(stats, 'DRAWN_GAME');
            expect(stats.winners.drawn).toBe(1);
        });

        it('does nothing when endResult is null or invalid', () => {
            const stats = createEmptyStats('2025-01-27');
            updateWinnerStats(stats, null);
            updateWinnerStats(stats, {});
            expect(stats.winners.human).toBe(0);
            expect(stats.winners.ai).toBe(0);
            expect(stats.winners.drawn).toBe(0);
        });
    });
});
