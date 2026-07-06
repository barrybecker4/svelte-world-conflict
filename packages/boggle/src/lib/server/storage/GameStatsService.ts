import { KVStorage } from '../KVStorage';
import type { DailyGameStats, StatsError } from './types';
import type { GameRecord } from '$lib/game/types';
import { isBoggleGameRecord } from '$lib/game/guards';
import { occupiedSlots } from '$lib/game/phases';
import { findAllWordsOnGrid } from '$lib/game/puzzleSolver';
import { validateWordSubmission } from '$lib/game/pathValidation';
import { logger } from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'boggle_stats:';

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
    stats[field] = Array.from(namesSet);
}

function normalizeDailyGameStats(stats: DailyGameStats): void {
    if (stats.startedPlayerNames === undefined) {
        stats.startedPlayerNames = [];
    }
    if (stats.uniquePlayerNames === undefined) {
        stats.uniquePlayerNames = [];
    }
    if (stats.wordsFoundSum === undefined) {
        const legacy = stats as DailyGameStats & { totalTurns?: number };
        stats.wordsFoundSum = legacy.totalTurns ?? 0;
    }
    if (stats.possibleWordsSum === undefined) {
        stats.possibleWordsSum = 0;
    }
}

function updatePlayerCounts(stats: DailyGameStats, game: GameRecord): void {
    const humans = humanPlayers(game);
    const aiPlayers = game.players.filter(p => p.name.trim() && p.isAI);

    stats.totalHumanPlayers += humans.length;
    stats.totalAiPlayers += aiPlayers.length;

    if (humans.length >= 2) {
        stats.gamesWithMultipleHumans++;
    }

    mergePlayerNames(stats, game, 'uniquePlayerNames');
}

function wordsFoundFromBreakdown(game: GameRecord): number {
    const breakdown = game.boggle.breakdown;
    if (!breakdown) return 0;

    const found = new Set<string>();
    for (const slot of occupiedSlots(game)) {
        for (const w of breakdown.bySlot[String(slot)]?.words ?? []) {
            if (w.valid && !w.duplicate) {
                found.add(w.word);
            }
        }
    }
    return found.size;
}

export function wordsFoundInGame(game: GameRecord): number {
    if (game.boggle.grid?.length) {
        const found = new Set<string>();
        for (const slot of occupiedSlots(game)) {
            const submitted = game.boggle.wordsBySlot[String(slot)] ?? [];
            for (const raw of submitted) {
                const validation = validateWordSubmission(game.boggle.grid, raw);
                if (validation.ok) {
                    found.add(validation.word);
                }
            }
        }
        if (found.size > 0) return found.size;
    }

    return wordsFoundFromBreakdown(game);
}

export function possibleWordsInGame(game: GameRecord): number {
    if (game.boggle.allPuzzleWords) return game.boggle.allPuzzleWords.length;
    if (!game.boggle.grid?.length) return 0;
    return findAllWordsOnGrid(game.boggle.grid).length;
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

    async recordRoundCompleted(game: GameRecord): Promise<void> {
        try {
            if (!isBoggleGameRecord(game)) return;

            const date = getTodayDateKey();
            const wordsFound = wordsFoundInGame(game);
            const possibleWords = possibleWordsInGame(game);
            logger.info(
                `Recording Boggle round stats for ${game.gameId} on ${date}: ${wordsFound} words found, ${possibleWords} possible`
            );

            const stats = await this.getOrCreateStats(date);

            stats.completedGames++;
            updatePlayerCounts(stats, game);
            updateWordStats(stats, game);

            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Boggle round stats:', error);
        }
    }

    async recordGameStarted(game?: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            if (game && isBoggleGameRecord(game)) {
                mergePlayerNames(stats, game, 'startedPlayerNames');
            }
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Boggle game started stats:', error);
        }
    }

    async recordPlayersSeen(game: GameRecord): Promise<void> {
        try {
            if (!isBoggleGameRecord(game)) return;

            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            mergePlayerNames(stats, game, 'startedPlayerNames');
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Boggle players seen stats:', error);
        }
    }

    async recordGameAbandoned(gameId: string): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.incompleteGames++;
            await this.saveStats(stats);
            logger.debug(`Recorded abandoned Boggle game for ${date}: ${gameId}`);
        } catch (error) {
            logger.error('Error recording Boggle game abandoned stats:', error);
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
                normalizeDailyGameStats(stats);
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
