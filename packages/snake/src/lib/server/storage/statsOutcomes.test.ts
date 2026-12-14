import { describe, it, expect } from 'vitest';
import { recordWinnerOutcome, recordCompletedGameStats } from './statsOutcomes';
import type { GameRecord } from './types';

function completedGame(matchWinnerIds: number[], endReason?: 'idle_timeout'): GameRecord {
    return {
        gameId: 'sn-test',
        status: 'COMPLETED',
        createdAt: 1,
        lastUpdateAt: 2,
        gameType: 'AI',
        players: [
            { slotIndex: 0, name: 'Alice', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'Bot', color: '#000', isAI: true }
        ],
        gameState: { matchWinnerIds, endReason } as GameRecord['gameState']
    };
}

function emptyStats() {
    return { humanWins: 0, aiWins: 0, draws: 0, completedGames: 0, uniquePlayerNames: [] as string[] };
}

describe('recordWinnerOutcome', () => {
    it('records human wins', () => {
        const stats = emptyStats();
        recordWinnerOutcome(stats, completedGame([0]));
        expect(stats.humanWins).toBe(1);
        expect(stats.aiWins).toBe(0);
    });

    it('records AI wins', () => {
        const stats = emptyStats();
        recordWinnerOutcome(stats, completedGame([1]));
        expect(stats.aiWins).toBe(1);
        expect(stats.humanWins).toBe(0);
    });

    it('records draws for empty winners', () => {
        const stats = emptyStats();
        recordWinnerOutcome(stats, completedGame([]));
        expect(stats.draws).toBe(1);
    });

    it('records draws when winner ids do not match players', () => {
        const stats = emptyStats();
        recordWinnerOutcome(stats, completedGame([99]));
        expect(stats.draws).toBe(1);
    });

    it('does not credit win or draw for idle_timeout no-result', () => {
        const stats = emptyStats();
        recordWinnerOutcome(stats, completedGame([], 'idle_timeout'));
        expect(stats.humanWins).toBe(0);
        expect(stats.aiWins).toBe(0);
        expect(stats.draws).toBe(0);
    });
});

describe('recordCompletedGameStats', () => {
    it('increments completed and merges unique human names', () => {
        const stats = emptyStats();
        recordCompletedGameStats(stats, completedGame([0]));
        expect(stats.completedGames).toBe(1);
        expect(stats.uniquePlayerNames).toContain('Alice');
        expect(stats.uniquePlayerNames).not.toContain('Bot');
    });
});
