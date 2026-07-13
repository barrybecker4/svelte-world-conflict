import { KVStorage } from '../KVStorage';
import type { DailyGameStats, StatsError } from './types';
import type { GameRecord } from '$lib/game/types';
import { isBabbleGameRecord } from '$lib/game/guards';
import { logger } from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'babble_stats:';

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
        wordsFoundSum: 0,
        possibleWordsSum: 0,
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

function humanPlayers(game: GameRecord) {
    return game.players.filter(p => p.name.trim() && !p.isAI);
}

function mergePlayerNames(
    stats: DailyGameStats,
    game: GameRecord,
    field: 'startedPlayerNames' | 'uniquePlayerNames'
): void {
    const namesSet = new Set(stats[field] ?? []);
    for (const player of humanPlayers(game)) {
        const name = player.name.trim();
        if (name) namesSet.add(name);
    }
    stats[field] = [...namesSet];
}

function normalizeDailyGameStats(stats: DailyGameStats): void {
    stats.startedPlayerNames ??= [];
    stats.uniquePlayerNames ??= [];
    stats.errors ??= [];
    stats.wordsFoundSum ??= 0;
    stats.possibleWordsSum ??= 0;
}

function updateCompletionPlayerStats(stats: DailyGameStats, game: GameRecord): void {
    const humans = humanPlayers(game);
    stats.totalHumanPlayers += humans.length;
    stats.totalAiPlayers += game.players.filter(p => p.isAI).length;
    if (humans.length > 1) {
        stats.gamesWithMultipleHumans++;
    }
    mergePlayerNames(stats, game, 'uniquePlayerNames');
}

export function wordsFoundInGame(game: GameRecord): number {
    return game.babble.moveHistory
        .filter(m => m.kind === 'place')
        .reduce((n, m) => n + (m.words?.length ?? 0), 0);
}

export function possibleWordsInGame(_game: GameRecord): number {
    return 0;
}

function updateWordStats(stats: DailyGameStats, game: GameRecord): void {
    stats.wordsFoundSum += wordsFoundInGame(game);
    stats.possibleWordsSum += possibleWordsInGame(game);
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
            normalizeDailyGameStats(existing);
            return existing;
        }

        return createEmptyStats(date);
    }

    private async saveStats(stats: DailyGameStats): Promise<void> {
        const key = this.getStatsKey(stats.date);
        await this.kv.put(key, stats);
    }

    async recordGameStarted(game: GameRecord): Promise<void> {
        if (!isBabbleGameRecord(game)) return;
        try {
            const stats = await this.getOrCreateStats(getTodayDateKey());
            stats.gamesStarted++;
            mergePlayerNames(stats, game, 'startedPlayerNames');
            await this.saveStats(stats);
        } catch (e) {
            logger.warn('[GameStatsService] recordGameStarted failed', e);
        }
    }

    async recordGameAbandoned(gameId: string): Promise<void> {
        try {
            const stats = await this.getOrCreateStats(getTodayDateKey());
            stats.incompleteGames++;
            stats.errors.push({
                timestamp: Date.now(),
                type: 'Abandoned',
                message: `Abandoned ${gameId}`
            });
            await this.saveStats(stats);
        } catch (e) {
            logger.warn('[GameStatsService] recordGameAbandoned failed', e);
        }
    }

    async recordGameCompleted(game: GameRecord): Promise<void> {
        if (!isBabbleGameRecord(game)) return;
        try {
            const stats = await this.getOrCreateStats(getTodayDateKey());
            stats.completedGames++;
            updateCompletionPlayerStats(stats, game);
            updateWordStats(stats, game);
            await this.saveStats(stats);
        } catch (e) {
            logger.warn('[GameStatsService] recordGameCompleted failed', e);
        }
    }

    async recordRoundCompleted(game: GameRecord): Promise<void> {
        await this.recordGameCompleted(game);
    }

    async recordPlayersSeen(game: GameRecord): Promise<void> {
        if (!isBabbleGameRecord(game)) return;
        try {
            const stats = await this.getOrCreateStats(getTodayDateKey());
            mergePlayerNames(stats, game, 'startedPlayerNames');
            await this.saveStats(stats);
        } catch (e) {
            logger.warn('[GameStatsService] recordPlayersSeen failed', e);
        }
    }

    async recordError(error: Error, gameId?: string): Promise<void> {
        try {
            const stats = await this.getOrCreateStats(getTodayDateKey());
            stats.errors.push({
                timestamp: Date.now(),
                type: error.name || 'Error',
                message: error.message,
                gameId
            });
            await this.saveStats(stats);
        } catch (e) {
            logger.warn('[GameStatsService] recordError failed', e);
        }
    }

    async getDailyStats(date: string): Promise<DailyGameStats | null> {
        const stats = await this.kv.get<DailyGameStats>(this.getStatsKey(date));
        if (!stats) return null;
        normalizeDailyGameStats(stats);
        return stats;
    }

    async getStatsForLastNDays(n: number): Promise<DailyGameStats[]> {
        const out: DailyGameStats[] = [];
        for (let i = n - 1; i >= 0; i--) {
            const date = getDateKeyNDaysAgo(i);
            const stats = await this.getDailyStats(date);
            out.push(stats ?? createEmptyStats(date));
        }
        return out;
    }

    /** Alias used by admin stats shared helper */
    async getRecentStats(days: number): Promise<DailyGameStats[]> {
        return this.getStatsForLastNDays(days);
    }
}
