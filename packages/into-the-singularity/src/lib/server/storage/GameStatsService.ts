/**
 * Service for tracking and retrieving daily game statistics (Into the Singularity).
 */
import { KVStorage } from './KVStorage';
import type { DailyGameStats, StatsError } from './types';
import type { GameRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'its_stats:';

function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        incompleteGames: 0,
        gamesStarted: 0,
        gamesWithMultipleHumans: 0,
        totalHumanPlayers: 0,
        totalAiPlayers: 0,
        startedPlayerNames: [],
        uniquePlayerNames: [],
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

function displayNameForPlayer(game: GameRecord, player: GameRecord['players'][0]): string {
    const name = (player.name || '').trim();
    if (name) return name;
    const companies = game.gameState?.companies;
    if (!player.companyId || !companies) return '';
    const company =
        companies instanceof Map
            ? companies.get(player.companyId)
            : (companies as Record<string, { name?: string }>)[player.companyId];
    return company?.name?.trim() ?? '';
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
        const displayName = displayNameForPlayer(game, player);
        if (displayName) namesSet.add(displayName);
    }
    stats.uniquePlayerNames = Array.from(namesSet);
}

function mergeStartedPlayerNames(stats: DailyGameStats, game: GameRecord): void {
    const namesSet = new Set(stats.startedPlayerNames ?? []);
    const humanPlayers = game.players.filter(p => !p.isAI);
    for (const player of humanPlayers) {
        const displayName = displayNameForPlayer(game, player);
        if (displayName) namesSet.add(displayName);
    }
    stats.startedPlayerNames = Array.from(namesSet);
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
        if (!existing) {
            return createEmptyStats(date);
        }
        if (existing.startedPlayerNames === undefined) {
            existing.startedPlayerNames = [];
        }
        return existing;
    }

    private async saveStats(stats: DailyGameStats): Promise<void> {
        const key = this.getStatsKey(stats.date);
        await this.kv.put(key, stats);
    }

    async recordGameStarted(game?: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            if (game) {
                mergeStartedPlayerNames(stats, game);
            }
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording game started stats:', error);
        }
    }

    async recordGameCompleted(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.completedGames++;
            updatePlayerCounts(stats, game);
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording game completion stats:', error);
        }
    }

    async recordGameAbandoned(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.incompleteGames++;
            updatePlayerCounts(stats, game);
            await this.saveStats(stats);
            logger.debug(`Recorded game abandoned for ${date}: ${game.gameId}`);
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
            return await this.kv.get<DailyGameStats>(key);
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
                results.push(stats ?? createEmptyStats(dateKey));
            }
            return results;
        } catch (error) {
            logger.error(`Error getting stats for last ${n} days:`, error);
            return [];
        }
    }
}
