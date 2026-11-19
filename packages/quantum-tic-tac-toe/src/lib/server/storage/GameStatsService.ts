/**
 * Service for tracking and retrieving daily game statistics
 */
import { KVStorage } from '../KVStorage';
import type { DailyGameStats, StatsError } from './types';
import type { GameRecord } from '#lib/game/types.js';
import { logger } from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'qttt_stats:';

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
        totalTurns: 0,
        minTurns: Infinity,
        maxTurns: 0,
        endReasons: {
            elimination: 0,
            turnLimit: 0,
            resignation: 0
        },
        winners: {
            human: 0,
            ai: 0,
            drawn: 0
        },
        errors: []
    };
}

function getTodayDateKey(): string {
    return new Date().toISOString().split('T')[0];
}

function getDateKeyNDaysAgo(daysAgo: number): string {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split('T')[0];
}

function updatePlayerCounts(stats: DailyGameStats, game: GameRecord): void {
    const humanPlayers = game.players.filter(p => !p.isAI);
    const aiPlayers = game.players.filter(p => p.isAI);

    stats.totalHumanPlayers += humanPlayers.length;
    stats.totalAiPlayers += aiPlayers.length;

    if (humanPlayers.length >= 2) {
        stats.gamesWithMultipleHumans++;
    }

    const namesSet = new Set(stats.uniquePlayerNames);
    for (const player of humanPlayers) {
        if (player.name) {
            namesSet.add(player.name);
        }
    }
    stats.uniquePlayerNames = Array.from(namesSet);
}

function moveCount(game: GameRecord): number {
    return Math.max(0, game.quantumState.nextMoveId - 1);
}

function updateTurnStats(stats: DailyGameStats, turns: number): void {
    stats.totalTurns += turns;
    stats.minTurns = Math.min(stats.minTurns === Infinity ? turns : stats.minTurns, turns);
    stats.maxTurns = Math.max(stats.maxTurns, turns);
}

function determineEndReason(game: GameRecord): 'ELIMINATION' | 'TURN_LIMIT' | 'RESIGNATION' | null {
    if (game.endReason === 'RESIGNATION') {
        return 'RESIGNATION';
    }
    const w = game.quantumState.winner;
    if (w === 'draw') {
        return null;
    }
    if (w === 0 || w === 1) {
        return 'ELIMINATION';
    }
    return null;
}

function updateEndReason(stats: DailyGameStats, reason: 'ELIMINATION' | 'TURN_LIMIT' | 'RESIGNATION' | null): void {
    if (!reason) return;
    switch (reason) {
        case 'ELIMINATION':
            stats.endReasons.elimination++;
            break;
        case 'TURN_LIMIT':
            stats.endReasons.turnLimit++;
            break;
        case 'RESIGNATION':
            stats.endReasons.resignation++;
            break;
    }
}

function updateWinnerStats(stats: DailyGameStats, game: GameRecord): void {
    const w = game.quantumState.winner;
    if (w === 'draw') {
        stats.winners.drawn++;
        return;
    }
    if (w !== 0 && w !== 1) return;
    const player = game.players.find(p => p.slotIndex === w);
    if (player?.isAI) {
        stats.winners.ai++;
    } else {
        stats.winners.human++;
    }
}

export class GameStatsService {
    private kv: KVStorage;

    constructor(platform: App.Platform) {
        this.kv = new KVStorage(platform);
    }

    static create(platform: App.Platform): GameStatsService {
        return new GameStatsService(platform);
    }

    private getStatsKey(date: string): string {
        return `${STATS_KEY_PREFIX}${date}`;
    }

    private async getOrCreateStats(date: string): Promise<DailyGameStats> {
        const key = this.getStatsKey(date);
        const existing = await this.kv.get<DailyGameStats>(key);

        if (existing) {
            if (existing.minTurns === null || existing.minTurns === undefined) {
                existing.minTurns = Infinity;
            }
            return existing;
        }

        return createEmptyStats(date);
    }

    private async saveStats(stats: DailyGameStats): Promise<void> {
        const key = this.getStatsKey(stats.date);
        const toSave = {
            ...stats,
            minTurns: stats.minTurns === Infinity ? null : stats.minTurns
        };
        await this.kv.put(key, toSave);
    }

    async recordGameCompleted(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            logger.info(`Recording QTTT game completion for ${game.gameId} on ${date}`);

            const stats = await this.getOrCreateStats(date);

            stats.completedGames++;

            updatePlayerCounts(stats, game);
            updateTurnStats(stats, moveCount(game));

            updateEndReason(stats, determineEndReason(game));
            updateWinnerStats(stats, game);

            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording game completion stats:', error);
        }
    }

    async recordGameStarted(): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording game started stats:', error);
        }
    }

    async recordGameAbandoned(gameId: string): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.incompleteGames++;
            await this.saveStats(stats);
            logger.debug(`Recorded game abandoned for ${date}: ${gameId}`);
        } catch (error) {
            logger.error('Error recording game abandoned stats:', error);
        }
    }

    async recordError(error: Error, gameId?: string): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);

            const statsError: StatsError = {
                timestamp: Date.now(),
                type: error.name || 'Error',
                message: error.message || String(error),
                gameId
            };

            stats.errors.push(statsError);
            await this.saveStats(stats);
        } catch (recordError) {
            logger.error('Error recording error stats:', recordError);
        }
    }

    async getDailyStats(date: string): Promise<DailyGameStats | null> {
        try {
            const key = this.getStatsKey(date);
            const stats = await this.kv.get<DailyGameStats>(key);

            if (stats) {
                if (stats.minTurns === null || stats.minTurns === undefined) {
                    stats.minTurns = Infinity;
                }
            }

            return stats;
        } catch (error) {
            logger.error(`Error getting daily stats for ${date}:`, error);
            return null;
        }
    }

    async getStatsForLastNDays(n: number): Promise<DailyGameStats[]> {
        try {
            const results: DailyGameStats[] = [];

            for (let i = n - 1; i >= 0; i--) {
                const dateKey = getDateKeyNDaysAgo(i);
                const stats = await this.getDailyStats(dateKey);

                if (stats) {
                    results.push(stats);
                } else {
                    results.push(createEmptyStats(dateKey));
                }
            }

            return results;
        } catch (error) {
            logger.error(`Error getting stats for last ${n} days:`, error);
            return [];
        }
    }
}
