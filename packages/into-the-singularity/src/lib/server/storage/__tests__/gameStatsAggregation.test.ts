import { describe, it, expect } from 'vitest';
import type { GameRecord, PlayerRecord } from '#lib/game/types.js';
import {
    createEmptyStats,
    displayNameForPlayer,
    mergeStartedPlayerNames,
    updatePlayerCounts
} from '../gameStatsAggregation';
import type { DailyGameStats } from '../types';

function human(partial: Partial<PlayerRecord> & Pick<PlayerRecord, 'playerId'>): PlayerRecord {
    return { name: '', isAI: false, joinedAt: 0, ...partial };
}

function minimalGame(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [],
        gameState: null,
        createdAt: 1,
        lastUpdateAt: 1,
        ...overrides
    } as GameRecord;
}

describe('gameStatsAggregation', () => {
    describe('displayNameForPlayer', () => {
        it('uses trimmed player name when set', () => {
            const game = minimalGame();
            expect(displayNameForPlayer(game, human({ playerId: 'p1', name: '  Ada  ' }))).toBe('Ada');
        });

        it('returns empty when no name and no company', () => {
            const game = minimalGame();
            expect(displayNameForPlayer(game, human({ playerId: 'p1', name: '   ' }))).toBe('');
        });

        it('falls back to company name from Map companies', () => {
            const companies = new Map([['c1', { name: 'Acme AI' }]]);
            const game = minimalGame({ gameState: { companies } as never });
            expect(displayNameForPlayer(game, human({ playerId: 'p1', name: '', companyId: 'c1' }))).toBe('Acme AI');
        });

        it('falls back to company name from plain object companies', () => {
            const game = minimalGame({
                gameState: { companies: { c2: { name: 'Globex' } } } as never
            });
            expect(displayNameForPlayer(game, human({ playerId: 'p1', name: '', companyId: 'c2' }))).toBe('Globex');
        });
    });

    describe('updatePlayerCounts', () => {
        it('counts humans and AI and increments gamesWithMultipleHumans', () => {
            const stats = createEmptyStats('2026-01-01');
            const game = minimalGame({
                players: [human({ playerId: 'h1', name: 'A' }), human({ playerId: 'h2', name: 'B' }), ai()]
            });
            updatePlayerCounts(stats, game);
            expect(stats.totalHumanPlayers).toBe(2);
            expect(stats.totalAiPlayers).toBe(1);
            expect(stats.gamesWithMultipleHumans).toBe(1);
            expect(stats.uniquePlayerNames.sort()).toEqual(['A', 'B']);
        });

        it('skips humans with empty display names for uniquePlayerNames', () => {
            const stats = createEmptyStats('2026-01-01');
            const game = minimalGame({
                players: [human({ playerId: 'h1', name: '' }), human({ playerId: 'h2', name: 'Z' })]
            });
            updatePlayerCounts(stats, game);
            expect(stats.uniquePlayerNames).toEqual(['Z']);
        });

        it('does not increment gamesWithMultipleHumans for a single human', () => {
            const stats = createEmptyStats('2026-01-01');
            updatePlayerCounts(stats, minimalGame({ players: [human({ playerId: 'h1', name: 'Solo' })] }));
            expect(stats.gamesWithMultipleHumans).toBe(0);
        });
    });

    describe('mergeStartedPlayerNames', () => {
        it('dedupes with existing startedPlayerNames', () => {
            const stats: DailyGameStats = {
                ...createEmptyStats('2026-01-02'),
                startedPlayerNames: ['Old']
            };
            mergeStartedPlayerNames(stats, minimalGame({ players: [human({ playerId: 'p1', name: 'Old' })] }));
            expect(stats.startedPlayerNames.sort()).toEqual(['Old']);
        });
    });
});

function ai(): PlayerRecord {
    return { playerId: 'ai1', name: 'Bot', isAI: true, joinedAt: 0 };
}
