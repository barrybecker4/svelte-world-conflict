import { KVStorage } from '../KVStorage';
import type { DailyGameStats, StatsError } from './types';
import type { GameRecord } from '$lib/game/types';
import { isSudokuGameRecord } from '$lib/game/guards';
import type { GridSize, PlayMode } from '$lib/game/constants';
import { countNamedPlayers } from '$lib/game/startFromLobby';
import { logger } from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'sudoku_race_stats:';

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
        gamesPlayed4x4: 0,
        gamesPlayed9x9: 0,
        gamesPlayed16x16: 0,
        gamesPlayedCompetitive: 0,
        gamesPlayedCollaborative: 0,
        completionTimeMsSum4x4: 0,
        completionTimeMsSum9x9: 0,
        completionTimeMsSum16x16: 0,
        completedGames4x4: 0,
        completedGames9x9: 0,
        completedGames16x16: 0,
        startedPlayerCountSum: 0,
        errors: []
    };
}

function normalizeDailyGameStats(stats: DailyGameStats): void {
    if (stats.gamesPlayed4x4 === undefined) stats.gamesPlayed4x4 = 0;
    if (stats.gamesPlayed9x9 === undefined) stats.gamesPlayed9x9 = 0;
    if (stats.gamesPlayed16x16 === undefined) stats.gamesPlayed16x16 = 0;
    if (stats.gamesPlayedCompetitive === undefined) stats.gamesPlayedCompetitive = 0;
    if (stats.gamesPlayedCollaborative === undefined) stats.gamesPlayedCollaborative = 0;
    if (stats.completionTimeMsSum4x4 === undefined) stats.completionTimeMsSum4x4 = 0;
    if (stats.completionTimeMsSum9x9 === undefined) stats.completionTimeMsSum9x9 = 0;
    if (stats.completionTimeMsSum16x16 === undefined) stats.completionTimeMsSum16x16 = 0;
    if (stats.completedGames4x4 === undefined) stats.completedGames4x4 = 0;
    if (stats.completedGames9x9 === undefined) stats.completedGames9x9 = 0;
    if (stats.completedGames16x16 === undefined) stats.completedGames16x16 = 0;
    if (stats.startedPlayerCountSum === undefined) stats.startedPlayerCountSum = 0;
}

function incrementGamesPlayedByGrid(stats: DailyGameStats, gridSize: GridSize): void {
    if (gridSize === 4) stats.gamesPlayed4x4++;
    else if (gridSize === 9) stats.gamesPlayed9x9++;
    else stats.gamesPlayed16x16++;
}

function incrementGamesPlayedByMode(stats: DailyGameStats, playMode: PlayMode): void {
    if (playMode === 'competitive') stats.gamesPlayedCompetitive++;
    else stats.gamesPlayedCollaborative++;
}

function recordCompletionTimeByGrid(stats: DailyGameStats, gridSize: GridSize, completionTimeMs: number): void {
    if (gridSize === 4) {
        stats.completionTimeMsSum4x4 += completionTimeMs;
        stats.completedGames4x4++;
    } else if (gridSize === 9) {
        stats.completionTimeMsSum9x9 += completionTimeMs;
        stats.completedGames9x9++;
    } else {
        stats.completionTimeMsSum16x16 += completionTimeMs;
        stats.completedGames16x16++;
    }
}

export function completionTimeMs(game: GameRecord): number | null {
    if (!isSudokuGameRecord(game)) return null;

    const s = game.sudoku;
    if (s.startedAt <= 0) return null;

    if (s.settings.playMode === 'collaborative') {
        if (!s.finishedAt) return null;
        return s.finishedAt - s.startedAt;
    }

    const winnerSlot = s.winnerSlotIndex;
    if (winnerSlot === undefined) return null;
    const finishedAt = s.finishedAtBySlot?.[String(winnerSlot)];
    if (!finishedAt) return null;
    return finishedAt - s.startedAt;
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
        await this.kv.put(this.getStatsKey(stats.date), stats);
    }

    async recordGameCompleted(game: GameRecord): Promise<void> {
        try {
            if (!isSudokuGameRecord(game)) return;
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.completedGames++;
            updatePlayerCounts(stats, game);

            const elapsed = completionTimeMs(game);
            if (elapsed != null && elapsed >= 0) {
                recordCompletionTimeByGrid(stats, game.sudoku.settings.gridSize, elapsed);
            }

            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Sudoku Race completed stats:', error);
        }
    }

    async recordGameStarted(game?: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            if (game && isSudokuGameRecord(game)) {
                mergePlayerNames(stats, game, 'startedPlayerNames');
                incrementGamesPlayedByGrid(stats, game.sudoku.settings.gridSize);
                incrementGamesPlayedByMode(stats, game.sudoku.settings.playMode);
                stats.startedPlayerCountSum += countNamedPlayers(game);
            }
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Sudoku Race game started stats:', error);
        }
    }

    async recordPlayersSeen(game: GameRecord): Promise<void> {
        try {
            if (!isSudokuGameRecord(game)) return;
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            mergePlayerNames(stats, game, 'startedPlayerNames');
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Sudoku Race players seen stats:', error);
        }
    }

    async recordGameAbandoned(gameId: string): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.incompleteGames++;
            await this.saveStats(stats);
            logger.debug(`Recorded abandoned Sudoku Race game for ${date}: ${gameId}`);
        } catch (error) {
            logger.error('Error recording Sudoku Race game abandoned stats:', error);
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
            const stats = await this.kv.get<DailyGameStats>(this.getStatsKey(date));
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
                results.push(stats ?? createEmptyStats(dateKey));
            }
            return results;
        } catch (error) {
            logger.error(`Error getting stats for last ${n} days:`, error);
            return [];
        }
    }
}
