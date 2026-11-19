import { KVStorage } from '../KVStorage';
import type { DailyGameStats } from './types';
import type { GameRecord } from '#lib/game/types.js';
import { isSudokuGameRecord } from '#lib/game/guards.js';
import type { GridSize, PlayMode } from '#lib/game/constants.js';
import { countNamedPlayers } from '#lib/game/lifecycle/startFromLobby.js';
import {
    applyCompletionPlayerStats,
    createDailyGameStatsService,
    mergeHumanPlayerNames,
    type DailyGameStatsService
} from 'multiplayer-framework/shared';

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
    stats.startedPlayerNames ??= [];
    stats.uniquePlayerNames ??= [];
    stats.errors ??= [];
    stats.gamesPlayed4x4 ??= 0;
    stats.gamesPlayed9x9 ??= 0;
    stats.gamesPlayed16x16 ??= 0;
    stats.gamesPlayedCompetitive ??= 0;
    stats.gamesPlayedCollaborative ??= 0;
    stats.completionTimeMsSum4x4 ??= 0;
    stats.completionTimeMsSum9x9 ??= 0;
    stats.completionTimeMsSum16x16 ??= 0;
    stats.completedGames4x4 ??= 0;
    stats.completedGames9x9 ??= 0;
    stats.completedGames16x16 ??= 0;
    stats.startedPlayerCountSum ??= 0;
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

function recordCompletionTimeByGrid(
    stats: DailyGameStats,
    gridSize: GridSize,
    completionTimeMsValue: number
): void {
    if (gridSize === 4) {
        stats.completionTimeMsSum4x4 += completionTimeMsValue;
        stats.completedGames4x4++;
    } else if (gridSize === 9) {
        stats.completionTimeMsSum9x9 += completionTimeMsValue;
        stats.completedGames9x9++;
    } else {
        stats.completionTimeMsSum16x16 += completionTimeMsValue;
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

function createService(platform: App.Platform): DailyGameStatsService<DailyGameStats, GameRecord> {
    const kv = new KVStorage(platform);
    return createDailyGameStatsService({
        keyPrefix: STATS_KEY_PREFIX,
        storage: kv,
        createEmptyStats,
        normalizeStats: normalizeDailyGameStats,
        isGameRecord: (g): g is GameRecord => isSudokuGameRecord(g),
        onGameStarted(stats, game) {
            stats.gamesStarted++;
            mergeHumanPlayerNames(stats, game, 'startedPlayerNames');
            incrementGamesPlayedByGrid(stats, game.sudoku.settings.gridSize);
            incrementGamesPlayedByMode(stats, game.sudoku.settings.playMode);
            stats.startedPlayerCountSum += countNamedPlayers(game);
        },
        onGameCompleted(stats, game) {
            stats.completedGames++;
            applyCompletionPlayerStats(stats, game);

            const elapsed = completionTimeMs(game);
            if (elapsed != null && elapsed >= 0) {
                recordCompletionTimeByGrid(stats, game.sudoku.settings.gridSize, elapsed);
            }
        },
        onPlayersSeen(stats, game) {
            mergeHumanPlayerNames(stats, game, 'startedPlayerNames');
        }
    });
}

export class GameStatsService {
    private readonly inner: DailyGameStatsService<DailyGameStats, GameRecord>;

    constructor(platform: App.Platform) {
        this.inner = createService(platform);
    }

    static create(platform: App.Platform): GameStatsService {
        return new GameStatsService(platform);
    }

    recordGameCompleted(game: GameRecord) {
        return this.inner.recordGameCompleted(game);
    }

    recordGameStarted(game?: GameRecord) {
        if (!game) return Promise.resolve();
        return this.inner.recordGameStarted(game);
    }

    recordPlayersSeen(game: GameRecord) {
        return this.inner.recordPlayersSeen(game);
    }

    recordGameAbandoned(gameId: string) {
        return this.inner.recordGameAbandoned(gameId);
    }

    recordError(error: Error, gameId?: string) {
        return this.inner.recordError(error, gameId);
    }

    getDailyStats(date: string) {
        return this.inner.getDailyStats(date);
    }

    getStatsForLastNDays(n: number) {
        return this.inner.getStatsForLastNDays(n);
    }
}
