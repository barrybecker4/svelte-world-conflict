import { KVStorage } from '../KVStorage';
import type { DailyGameStats, StatsError } from './types';
import type { GameRecord } from '$lib/game/types';
import { isFermiGameRecord } from '$lib/game/guards';
import { logger } from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'fermi_stats:';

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

function roundsForCompletedGame(game: GameRecord): number {
    return Math.max(0, game.fermi.totalRounds);
}

function updatePlayerCounts(stats: DailyGameStats, game: GameRecord): void {
    const humanPlayers = game.players.filter((p) => !p.isAI);
    const aiPlayers = game.players.filter((p) => p.isAI);

    stats.totalHumanPlayers += humanPlayers.length;
    stats.totalAiPlayers += aiPlayers.length;

    if (humanPlayers.length >= 2) {
        stats.gamesWithMultipleHumans++;
    }

    const namesSet = new Set(stats.uniquePlayerNames);
    for (const player of humanPlayers) {
        const name = player.name?.trim();
        if (name) {
            namesSet.add(name);
        }
    }
    stats.uniquePlayerNames = Array.from(namesSet);
}

function updateRoundStats(stats: DailyGameStats, rounds: number): void {
    stats.totalTurns += rounds;
    stats.minTurns = Math.min(stats.minTurns === Infinity ? rounds : stats.minTurns, rounds);
    stats.maxTurns = Math.max(stats.maxTurns, rounds);
}

function updateWinnerStats(stats: DailyGameStats, game: GameRecord): void {
    const seated = game.players.filter((p) => p.name);
    if (seated.length === 0) {
        stats.winners.drawn++;
        return;
    }
    const scores = game.fermi.scores;
    let max = -Infinity;
    for (const p of seated) {
        max = Math.max(max, scores[String(p.slotIndex)] ?? 0);
    }
    const leaders = seated.filter((p) => (scores[String(p.slotIndex)] ?? 0) === max);
    if (leaders.length !== 1) {
        stats.winners.drawn++;
        return;
    }
    const w = leaders[0];
    if (w.isAI) {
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
            if (!isFermiGameRecord(game)) return;

            const date = getTodayDateKey();
            logger.info(`Recording Fermi game completion for ${game.gameId} on ${date}`);

            const stats = await this.getOrCreateStats(date);

            stats.completedGames++;

            updatePlayerCounts(stats, game);
            const rounds = roundsForCompletedGame(game);
            updateRoundStats(stats, rounds);

            stats.endReasons.elimination++;

            updateWinnerStats(stats, game);

            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Fermi game completion stats:', error);
        }
    }

    async recordGameStarted(): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Fermi game started stats:', error);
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
